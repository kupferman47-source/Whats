import { Timestamp } from 'firebase/firestore';

export type CaptureMode = 'capture_lead' | 'direct_redirect';

export type MetaEventName =
  | 'Lead'
  | 'Contact'
  | 'CompleteRegistration'
  | 'InitiateCheckout'
  | 'Purchase'
  | 'ViewContent';

export interface PublicLink {
  slug: string;
  ownerId: string;
  title: string;
  subtitle: string;
  destinationPhone: string;
  defaultMessage: string;
  captureMode: CaptureMode;
  buttonText: string;
  pixelId: string;
  metaEventName: MetaEventName;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface RedirectRecord {
  id: string;
  linkSlug: string;
  linkTitle: string;
  ownerId: string;
  phoneNumber: string;
  phoneSha256: string;
  leadName: string;
  destinationPhone: string;
  captureType: 'lead_phone' | 'destination_direct';
  pixelId: string;
  metaEventName: string;
  eventId: string;
  pixelFired: boolean;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  fbclid: string;
  exportedToMeta: boolean;
  notes: string;
  createdAt: Timestamp;
}

export interface UserSettings {
  defaultPixelId: string;
  defaultWhatsapp: string;
  businessName: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
