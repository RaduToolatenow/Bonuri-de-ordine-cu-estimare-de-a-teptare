import { Type } from 'class-transformer';
import { IsDefined, IsUrl, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';

export class TakeTicketDto {
  @IsUUID('all', { message: 'Alege un serviciu.' })
  serviceId!: string;
}

// D-027: the server sends to this address, so only the push services of Chrome, Firefox,
// Safari and Edge are accepted, over https.
const PUSH_HOSTS = ['fcm.googleapis.com', /^[a-z0-9-]+\.push\.services\.mozilla\.com$/, 'web.push.apple.com', /^[a-z0-9-]+\.notify\.windows\.com$/];
const BAD_ENDPOINT = 'Adresa de notificare nu este validă.';
const BAD_KEYS = 'Cheile de notificare nu sunt valide.';
const BASE64URL = /^[A-Za-z0-9_-]+$/;

class PushKeysDto {
  @Matches(BASE64URL, { message: BAD_KEYS })
  @MaxLength(200, { message: BAD_KEYS })
  p256dh!: string;

  @Matches(BASE64URL, { message: BAD_KEYS })
  @MaxLength(200, { message: BAD_KEYS })
  auth!: string;
}

/** The browser's PushSubscription, as the ticket page sends it. */
export class PushSubscriptionDto {
  @IsUrl({ protocols: ['https'], require_protocol: true, host_whitelist: PUSH_HOSTS }, { message: BAD_ENDPOINT })
  @MaxLength(1000, { message: BAD_ENDPOINT })
  endpoint!: string;

  @IsDefined({ message: BAD_KEYS })
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;
}
