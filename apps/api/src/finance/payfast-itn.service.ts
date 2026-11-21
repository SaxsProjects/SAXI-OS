import { Injectable, Logger, Optional } from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import { promises as dns } from 'node:dns';
import { AuditService } from '../audit/audit.service';
import { FinanceRepository } from './finance.repository';
import { payfastEncode, payfastSignature } from './finance.service';

/** Hosts PayFast documents as ITN sources; their resolved IPs form the allow-list. */
const PAYFAST_HOSTS = ['www.payfast.co.za', 'sandbox.payfast.co.za', 'w1w.payfast.co.za', 'w2w.payfast.co.za'];

export type ItnOutcome =
  | { ok: true; action: 'recorded'; paymentId: string; invoiceStatus?: string; receiptNumber?: string }
  | { ok: true; action: 'duplicate'; paymentId: string }
  | { ok: true; action: 'ignored'; reason: string }
  | { ok: false; reason: string };

/**
 * PayFast Instant Transaction Notification handler. A payment is only recorded
 * after ALL of PayFast's documented checks pass:
 *   1. signature matches (MD5 over posted fields in order + passphrase)
 *   2. request came from a PayFast IP (configurable for proxied setups)
 *   3. merchant_id is ours and amount_gross matches the invoice's outstanding total
 *   4. PayFast's own /eng/query/validate endpoint answers VALID
 * Anything else is rejected and nothing is written, per the reality-first rule.
 */
@Injectable()
export class PayfastItnService {
  private readonly logger = new Logger(PayfastItnService.name);

  constructor(
    private readonly financeRepository: FinanceRepository,
    @Optional() private readonly auditService?: AuditService,
  ) {}

  private get merchantId() { return process.env.PAYFAST_MERCHANT_ID ?? ''; }
  private get passphrase() { return process.env.PAYFAST_PASSPHRASE ?? ''; }
  private get sandbox() { return process.env.PAYFAST_SANDBOX === 'true'; }
  private get verifySourceIp() { return process.env.PAYFAST_VERIFY_SOURCE_IP !== 'false'; }

  /** Parses the raw urlencoded body, preserving PayFast's field order (needed for the signature). */
  static parseBody(raw: string): Array<[string, string]> {
    return Array.from(new URLSearchParams(raw).entries());
  }

  async handle(fields: Array<[string, string]>, sourceIp: string | undefined): Promise<ItnOutcome> {
    if (!this.merchantId) return this.reject('PayFast merchant configuration is missing');
    const data = Object.fromEntries(fields);

    const signed = fields.filter(([k]) => k !== 'signature');
    const expected = payfastSignature(signed, this.passphrase, true);
    if (!data.signature || !safeEqual(data.signature, expected)) return this.reject('Signature mismatch');

    if (this.verifySourceIp && !(await this.isPayfastSource(sourceIp))) return this.reject(`Source IP ${sourceIp ?? 'unknown'} is not a PayFast host`);

    if (data.merchant_id !== this.merchantId) return this.reject('merchant_id does not match this account');

    const invoiceId = data.m_payment_id;
    const reference = data.pf_payment_id;
    const amount = Number(data.amount_gross);
    if (!invoiceId || !reference || !Number.isFinite(amount) || amount <= 0) return this.reject('Missing m_payment_id, pf_payment_id or amount_gross');

    // PayFast retries ITNs it thinks failed; a signed replay of an already-recorded
    // payment must be acknowledged (200), not rejected by the amount check below.
    const already = await this.financeRepository.findPaymentByReference('payfast', reference);
    if (already) return { ok: true, action: 'duplicate', paymentId: already.id };

    const invoice = await this.financeRepository.getInvoice(invoiceId).catch(() => null);
    if (!invoice) return this.reject(`Invoice ${invoiceId} not found`);
    const outstanding = Math.round((invoice.total - invoice.amountPaid) * 100) / 100;
    if (Math.abs(outstanding - amount) > 0.01) return this.reject(`amount_gross ${amount.toFixed(2)} does not match outstanding ${outstanding.toFixed(2)}`);

    const paramString = signed.map(([k, v]) => `${k}=${payfastEncode(v)}`).join('&');
    if (!(await this.validateWithPayfast(paramString))) return this.reject('PayFast server validation did not return VALID');

    if (data.payment_status !== 'COMPLETE') {
      await this.audit('payfast_itn_non_complete', invoiceId, { reference, paymentStatus: data.payment_status });
      return { ok: true, action: 'ignored', reason: `payment_status ${data.payment_status ?? 'missing'}` };
    }

    const result = await this.financeRepository.recordVerifiedPayment({
      invoiceId, amount, method: 'payfast', reference, receiptNumber: `RCPT-PF-${reference}`,
    });
    if (result.duplicate) return { ok: true, action: 'duplicate', paymentId: result.paymentId };

    await this.audit('payfast_payment_verified', invoiceId, { reference, amount, paymentId: result.paymentId, invoiceStatus: result.invoiceStatus });
    return { ok: true, action: 'recorded', paymentId: result.paymentId, invoiceStatus: result.invoiceStatus, receiptNumber: result.receiptNumber };
  }

  /** Resolves PayFast's published hosts and checks the caller is one of them. */
  async isPayfastSource(ip: string | undefined): Promise<boolean> {
    if (!ip) return false;
    const normalized = ip.replace(/^::ffff:/, '');
    const lookups = await Promise.allSettled(PAYFAST_HOSTS.map((h) => dns.lookup(h, { all: true })));
    return lookups.some((r) => r.status === 'fulfilled' && r.value.some((a) => a.address === normalized));
  }

  /** PayFast's server-side confirmation step; anything but a literal VALID is a failure. */
  async validateWithPayfast(paramString: string): Promise<boolean> {
    const host = this.sandbox ? 'sandbox.payfast.co.za' : 'www.payfast.co.za';
    try {
      const res = await fetch(`https://${host}/eng/query/validate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: paramString,
        signal: AbortSignal.timeout(10_000),
      });
      return res.ok && (await res.text()).trim() === 'VALID';
    } catch (err) {
      this.logger.warn(`PayFast validate call failed: ${(err as Error).message}`);
      return false;
    }
  }

  private reject(reason: string): ItnOutcome {
    this.logger.warn(`Rejected PayFast ITN: ${reason}`);
    return { ok: false, reason };
  }

  private async audit(action: string, invoiceId: string, metadata: Record<string, unknown>) {
    await this.auditService?.record({ actorType: 'system', actorId: 'payfast', action, entityType: 'invoice', entityId: invoiceId, metadata }).catch((err) => this.logger.error(`Audit write failed: ${(err as Error).message}`));
  }
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
