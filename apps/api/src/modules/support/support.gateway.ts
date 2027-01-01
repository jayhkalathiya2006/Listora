import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../../common/prisma/prisma.module';

@WebSocketGateway({
  cors: {
    origin: process.env.WEB_APP_URL || 'http://localhost:3000',
    credentials: true,
  },
})
export class SupportGateway implements OnGatewayConnection {
  private readonly logger = new Logger(SupportGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ||
      (client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') as string | undefined);

    if (!token) {
      client.disconnect(true);
      return;
    }

    const userSecret = this.configService.get<string>('USER_JWT_ACCESS_SECRET');
    const adminSecret = this.configService.get<string>('ADMIN_JWT_ACCESS_SECRET');

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string; role: string }>(token, {
        secret: userSecret,
      });
      if (payload.role === 'USER') {
        client.data.actorType = 'USER';
        client.data.actorId = payload.sub;
        await client.join(`user:${payload.sub}`);
        return;
      }
    } catch {
      // Try admin secret next
    }

    try {
      const payload = await this.jwtService.verifyAsync<{ sub: string; role: string }>(token, {
        secret: adminSecret,
      });
      if (payload.role === 'SUPER_ADMIN') {
        client.data.actorType = 'SUPER_ADMIN';
        client.data.actorId = payload.sub;
        await client.join('admins');
        return;
      }
    } catch {
      // Unauthorized
    }

    client.disconnect(true);
  }

  @SubscribeMessage('ticket:join')
  async handleJoinTicket(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: { ticketId?: string },
  ) {
    if (!payload?.ticketId || !client.data.actorId) return;

    if (client.data.actorType === 'SUPER_ADMIN') {
      await client.join(`ticket:${payload.ticketId}`);
      return { joined: payload.ticketId };
    }

    const owned = await this.prisma.supportTicket.findFirst({
      where: { id: payload.ticketId, userId: client.data.actorId },
      select: { id: true },
    });
    if (owned) {
      await client.join(`ticket:${payload.ticketId}`);
      return { joined: payload.ticketId };
    }
    return { error: 'Forbidden' };
  }

  emitTicketMessage(ticketId: string, userId: string, message: unknown) {
    if (!this.server) return;
    this.server.to(`ticket:${ticketId}`).emit('ticket:message', { ticketId, message });
    this.server.to(`user:${userId}`).emit('notification:new', { type: 'SUPPORT_REPLY', ticketId });
    this.server.to('admins').emit('ticket:updated', { ticketId });
  }

  emitTicketCreated(ticket: unknown) {
    if (!this.server) return;
    this.server.to('admins').emit('ticket:created', ticket);
    this.logger.debug('Emitted ticket:created to admins');
  }
}
