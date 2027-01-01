import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  NotificationType,
  TicketPriority,
  TicketSenderType,
  TicketStatus,
} from '@prisma/client';
import * as path from 'node:path';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { AdminUpdateTicketDto, CreateTicketDto, PostTicketMessageDto } from './dto/support.dto';
import { SupportGateway } from './support.gateway';

const ALLOWED_ATTACHMENT_EXTS = new Set(['png', 'jpg', 'jpeg', 'webp', 'pdf', 'txt', 'csv', 'xlsx']);

function detectSafeAttachmentExt(file: Express.Multer.File): string {
  const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
  if (!ALLOWED_ATTACHMENT_EXTS.has(ext)) {
    throw new BadRequestException(
      `Unsupported attachment type ".${ext}". Allowed: PNG, JPG, WEBP, PDF, TXT, CSV, XLSX.`,
    );
  }
  const buf = file.buffer;
  // Basic magic-byte signature validation for binary formats
  if (ext === 'png' && !buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    throw new BadRequestException('Invalid PNG file signature');
  }
  if ((ext === 'jpg' || ext === 'jpeg') && (buf[0] !== 0xff || buf[1] !== 0xd8)) {
    throw new BadRequestException('Invalid JPEG file signature');
  }
  if (ext === 'pdf' && buf.subarray(0, 5).toString('utf8') !== '%PDF-') {
    throw new BadRequestException('Invalid PDF file signature');
  }
  if (ext === 'xlsx' && (buf[0] !== 0x50 || buf[1] !== 0x4b)) {
    throw new BadRequestException('Invalid XLSX archive signature');
  }
  return ext;
}

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly gateway: SupportGateway,
  ) {}

  private async saveAttachments(
    ticketId: string,
    messageId: string,
    files?: Express.Multer.File[],
  ) {
    if (!files || files.length === 0) return [];
    if (files.length > 5) {
      throw new BadRequestException('Maximum 5 attachments per ticket message');
    }

    const saved = [];
    for (const file of files) {
      if (file.size > 10 * 1024 * 1024) {
        throw new BadRequestException(`Attachment ${file.originalname} exceeds 10 MB limit`);
      }
      const ext = detectSafeAttachmentExt(file);
      const stored = await this.storage.saveBuffer(`tickets/${ticketId}`, ext, file.buffer);
      const record = await this.prisma.ticketAttachment.create({
        data: {
          messageId,
          originalFilename: path.basename(file.originalname).slice(0, 255),
          mimeType: file.mimetype || 'application/octet-stream',
          sizeBytes: stored.sizeBytes,
          storageKey: stored.storageKey,
        },
      });
      saved.push(record);
    }
    return saved;
  }

  async createUserTicket(
    userId: string,
    dto: CreateTicketDto,
    files?: Express.Multer.File[],
  ) {
    const ticketNumber = `TKT-${Date.now().toString(36).toUpperCase()}`;

    const created = await this.prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId,
        category: dto.category,
        subject: dto.subject.trim(),
        description: dto.description.trim(),
        priority: TicketPriority.MEDIUM,
        status: TicketStatus.OPEN,
        messages: {
          create: {
            senderType: TicketSenderType.USER,
            senderId: userId,
            messageBody: dto.description.trim(),
          },
        },
      },
      include: {
        messages: { include: { attachments: true } },
      },
    });

    if (files?.length && created.messages[0]) {
      await this.saveAttachments(created.id, created.messages[0].id, files);
    }

    // Notify Super Admins in DB & via Socket.IO
    const admins = await this.prisma.superAdmin.findMany({
      where: { isActive: true },
      select: { id: true },
    });
    if (admins.length > 0) {
      await this.prisma.notification.createMany({
        data: admins.map((a) => ({
          adminId: a.id,
          type: NotificationType.SUPPORT_REPLY,
          title: `New Support Ticket ${ticketNumber}`,
          body: dto.subject.trim(),
          actionUrl: '/admin/tickets',
        })),
      });
    }

    const fullTicket = await this.getUserTicketDetail(userId, created.id);
    this.gateway.emitTicketCreated(fullTicket);

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: userId,
        action: 'SUPPORT_TICKET_CREATED',
        resourceType: 'support_ticket',
        resourceId: created.id,
      },
    });

    return fullTicket;
  }

  async listUserTickets(userId: string) {
    return this.prisma.supportTicket.findMany({
      where: { userId },
      orderBy: { lastMessageAt: 'desc' },
      include: {
        _count: { select: { messages: true } },
      },
    });
  }

  async getUserTicketDetail(userId: string, ticketId: string) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, userId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { attachments: true },
        },
        refundRequest: true,
      },
    });
    if (!ticket) {
      throw new NotFoundException('Support ticket not found');
    }
    return ticket;
  }

  async replyAsUser(
    userId: string,
    ticketId: string,
    dto: PostTicketMessageDto,
    files?: Express.Multer.File[],
  ) {
    const ticket = await this.prisma.supportTicket.findFirst({
      where: { id: ticketId, userId },
    });
    if (!ticket) throw new NotFoundException('Support ticket not found');
    if (ticket.status === TicketStatus.CLOSED) {
      throw new BadRequestException('This ticket is closed. Open a new ticket for further help.');
    }

    const now = new Date();
    const message = await this.prisma.ticketMessage.create({
      data: {
        ticketId,
        senderType: TicketSenderType.USER,
        senderId: userId,
        messageBody: dto.messageBody.trim(),
      },
    });

    await this.saveAttachments(ticketId, message.id, files);

    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        lastMessageAt: now,
        status: ticket.status === TicketStatus.RESOLVED ? TicketStatus.OPEN : ticket.status,
      },
    });

    const fullMsg = await this.prisma.ticketMessage.findUnique({
      where: { id: message.id },
      include: { attachments: true },
    });

    this.gateway.emitTicketMessage(ticketId, userId, fullMsg);
    return fullMsg;
  }

  async downloadAttachmentForUser(userId: string, attachmentId: string) {
    const attachment = await this.prisma.ticketAttachment.findFirst({
      where: {
        id: attachmentId,
        message: { ticket: { userId } },
      },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    const buffer = await this.storage.readBuffer(attachment.storageKey);
    return { buffer, attachment };
  }

  // =====================================
  // SUPER ADMIN SUPPORT MANAGEMENT
  // =====================================

  async adminListTickets(status?: TicketStatus, priority?: TicketPriority) {
    return this.prisma.supportTicket.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(priority ? { priority } : {}),
      },
      orderBy: [{ lastMessageAt: 'desc' }],
      include: {
        user: { select: { id: true, fullName: true, email: true } },
        refundRequest: { select: { id: true, status: true, isWithin28hWindow: true } },
        _count: { select: { messages: true } },
      },
    });
  }

  async adminGetTicketDetail(ticketId: string) {
    const ticket = await this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: {
        user: { select: { id: true, fullName: true, email: true, status: true } },
        messages: {
          orderBy: { createdAt: 'asc' },
          include: { attachments: true },
        },
        refundRequest: true,
      },
    });
    if (!ticket) throw new NotFoundException('Ticket not found');
    return ticket;
  }

  async adminReply(
    adminId: string,
    ticketId: string,
    dto: PostTicketMessageDto,
    files?: Express.Multer.File[],
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    const now = new Date();
    const message = await this.prisma.ticketMessage.create({
      data: {
        ticketId,
        senderType: TicketSenderType.SUPER_ADMIN,
        senderId: adminId,
        messageBody: dto.messageBody.trim(),
      },
    });

    await this.saveAttachments(ticketId, message.id, files);

    await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        assignedAdminId: ticket.assignedAdminId || adminId,
        status: ticket.status === TicketStatus.OPEN ? TicketStatus.IN_PROGRESS : ticket.status,
        lastMessageAt: now,
      },
    });

    await this.prisma.notification.create({
      data: {
        userId: ticket.userId,
        type: NotificationType.SUPPORT_REPLY,
        title: `Support Reply: ${ticket.ticketNumber}`,
        body: dto.messageBody.trim().slice(0, 140),
        actionUrl: '/support',
      },
    });

    const fullMsg = await this.prisma.ticketMessage.findUnique({
      where: { id: message.id },
      include: { attachments: true },
    });

    this.gateway.emitTicketMessage(ticketId, ticket.userId, fullMsg);
    return fullMsg;
  }

  async adminUpdateTicket(adminId: string, ticketId: string, dto: AdminUpdateTicketDto) {
    const existing = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!existing) throw new NotFoundException('Ticket not found');

    const updated = await this.prisma.supportTicket.update({
      where: { id: ticketId },
      data: {
        priority: dto.priority,
        status: dto.status,
        assignedAdminId: existing.assignedAdminId || adminId,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.SUPER_ADMIN,
        actorId: adminId,
        action: 'ADMIN_TICKET_UPDATED',
        resourceType: 'support_ticket',
        resourceId: ticketId,
        metadata: { priority: updated.priority, status: updated.status },
      },
    });

    return updated;
  }

  async adminDownloadAttachment(attachmentId: string) {
    const attachment = await this.prisma.ticketAttachment.findUnique({
      where: { id: attachmentId },
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    const buffer = await this.storage.readBuffer(attachment.storageKey);
    return { buffer, attachment };
  }
}
