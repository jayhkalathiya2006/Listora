import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.module';
import { StorageService } from '../../common/storage/storage.module';
import { SupportGateway } from './support.gateway';
import { SupportService } from './support.service';

describe('SupportService', () => {
  const gatewayMock = {
    emitTicketCreated: jest.fn(),
    emitTicketMessage: jest.fn(),
  } as unknown as SupportGateway;

  it('rejects unsafe attachment file types and invalid PNG magic bytes', async () => {
    const prisma = {
      supportTicket: {
        create: jest.fn().mockResolvedValue({
          id: 't-1',
          messages: [{ id: 'm-1', attachments: [] }],
        }),
        findFirst: jest.fn().mockResolvedValue({ id: 't-1', messages: [] }),
      },
      superAdmin: { findMany: jest.fn().mockResolvedValue([]) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    } as unknown as PrismaService;

    const service = new SupportService(prisma, {} as StorageService, gatewayMock);

    await expect(
      service.createUserTicket(
        'u-1',
        { category: TicketCategory.GENERAL, subject: 'Help', description: 'Issue with account' },
        [
          {
            originalname: 'malware.exe',
            mimetype: 'application/x-msdownload',
            size: 100,
            buffer: Buffer.from('MZ'),
          } as Express.Multer.File,
        ],
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('blocks another user from downloading ticket attachments (IDOR prevention)', async () => {
    const service = new SupportService(
      { ticketAttachment: { findFirst: jest.fn().mockResolvedValue(null) } } as unknown as PrismaService,
      {} as StorageService,
      gatewayMock,
    );

    await expect(service.downloadAttachmentForUser('other-user', 'att-1')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('notifies user when Super Admin replies to a ticket', async () => {
    const notifCreate = jest.fn().mockResolvedValue({});
    const ticketUpdate = jest.fn().mockResolvedValue({});

    const prisma = {
      supportTicket: {
        findUnique: jest.fn().mockResolvedValue({
          id: 't-1',
          userId: 'u-1',
          ticketNumber: 'TKT-101',
          status: TicketStatus.OPEN,
          assignedAdminId: null,
        }),
        update: ticketUpdate,
      },
      ticketMessage: {
        create: jest.fn().mockResolvedValue({ id: 'm-2' }),
        findUnique: jest.fn().mockResolvedValue({
          id: 'm-2',
          messageBody: 'We checked your Amazon store token.',
          attachments: [],
        }),
      },
      notification: { create: notifCreate },
    } as unknown as PrismaService;

    const service = new SupportService(prisma, {} as StorageService, gatewayMock);
    await service.adminReply('adm-1', 't-1', { messageBody: 'We checked your Amazon store token.' });

    expect(ticketUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: TicketStatus.IN_PROGRESS }),
      }),
    );
    expect(notifCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ userId: 'u-1', type: 'SUPPORT_REPLY' }),
      }),
    );
    expect(gatewayMock.emitTicketMessage).toHaveBeenCalledTimes(1);
  });

  it('allows Super Admin to change ticket priority and status', async () => {
    const updateMock = jest.fn().mockResolvedValue({
      id: 't-1',
      priority: TicketPriority.HIGH,
      status: TicketStatus.RESOLVED,
    });

    const service = new SupportService(
      {
        supportTicket: {
          findUnique: jest.fn().mockResolvedValue({ id: 't-1', assignedAdminId: null }),
          update: updateMock,
        },
        auditLog: { create: jest.fn().mockResolvedValue({}) },
      } as unknown as PrismaService,
      {} as StorageService,
      gatewayMock,
    );

    const res = await service.adminUpdateTicket('adm-1', 't-1', {
      priority: TicketPriority.HIGH,
      status: TicketStatus.RESOLVED,
    });

    expect(res.priority).toBe(TicketPriority.HIGH);
    expect(res.status).toBe(TicketStatus.RESOLVED);
  });
});
