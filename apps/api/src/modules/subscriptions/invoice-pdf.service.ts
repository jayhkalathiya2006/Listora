import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import PDFDocument from 'pdfkit';

@Injectable()
export class InvoicePdfService {
  constructor(private readonly configService: ConfigService) {}

  async generateInvoicePdf(input: {
    invoiceNumber: string;
    issuedAt: Date;
    customerName: string;
    customerEmail: string;
    planName: string;
    billingCycle: string;
    amount: number;
    currency: string;
    paymentId: string;
    startsAt: Date;
    expiresAt: Date | null;
  }): Promise<Buffer> {
    const appName = this.configService.get<string>('APP_NAME') || 'Listora';

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(20).text(`${appName} — Subscription Invoice`, { align: 'left' });
      doc.moveDown(0.5);
      doc.fontSize(10).fillColor('#475569').text(`Invoice #: ${input.invoiceNumber}`);
      doc.text(`Issued Date: ${input.issuedAt.toISOString().slice(0, 10)}`);
      doc.text(`Payment Ref: ${input.paymentId}`);
      doc.moveDown(1);

      doc.fontSize(12).fillColor('#0F172A').text('Billed To:');
      doc.fontSize(10).fillColor('#334155').text(input.customerName);
      doc.text(input.customerEmail);
      doc.moveDown(1);

      doc.fontSize(12).fillColor('#0F172A').text('Plan Details:');
      doc.fontSize(10).fillColor('#334155');
      doc.text(`Plan: ${input.planName} (${input.billingCycle})`);
      doc.text(`Start Date: ${input.startsAt.toISOString().slice(0, 10)}`);
      doc.text(
        `Expiry Date: ${input.expiresAt ? input.expiresAt.toISOString().slice(0, 10) : 'No Expiry'}`,
      );
      doc.moveDown(1);

      doc.fontSize(14).fillColor('#0F172A').text(
        `Total Paid: ${input.currency} ${input.amount.toFixed(2)}`,
      );
      doc.moveDown(1.5);
      doc
        .fontSize(9)
        .fillColor('#64748B')
        .text(
          'Refund Policy: Requests submitted to Support within 28 hours of purchase may be eligible for review.',
        );

      doc.end();
    });
  }
}
