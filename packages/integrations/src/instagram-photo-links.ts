import { createHmac } from 'node:crypto';
import { CredentialCipher } from './credential-cipher.js';

// Only the delivery worker issues links. The public endpoint never accepts storage keys.
export class InstagramPhotoLinks {
  private readonly cipher: CredentialCipher;
  constructor(key: Buffer, private readonly origin: string) {
    this.cipher = new CredentialCipher(createHmac('sha256', key).update('instagram-outbound-photo/v1').digest());
  }

  issue(tenantId: string, attachmentId: string, now: Date) {
    const ticket = this.cipher.encrypt([tenantId, attachmentId, now.getTime() + 300_000].join(':'));
    return new URL('/api/media/instagram-reply/photo.jpg?ticket=' + ticket, this.origin).href;
  }

  read(ticket: string, now: Date) {
    if (!ticket || ticket.length > 300) return null;
    try {
      const [tenantId, attachmentId, expires] = this.cipher.decrypt(ticket).split(':');
      if (tenantId && attachmentId && Number(expires) > now.getTime()) return { tenantId, attachmentId };
    } catch { /* Reject malformed and unauthenticated tickets identically. */ }
    return null;
  }
}
