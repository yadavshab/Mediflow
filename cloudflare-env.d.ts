declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    MEDIFLOW_WA_APP_SECRET?: string;
    MEDIFLOW_WA_VERIFY_TOKEN?: string;
    MEDIFLOW_WA_FAMILY_TEMPLATE?: string;
    MEDIFLOW_TWILIO_SID?: string;
    MEDIFLOW_TWILIO_TOKEN?: string;
    MEDIFLOW_TWILIO_VERIFY_SID?: string;
    MEDIFLOW_PII_KEY?: string;
    MEDIFLOW_GOOGLE_PLACES_KEY?: string;
    MEDIFLOW_WA_TOKEN?: string;
    MEDIFLOW_WA_PHONE_ID?: string;
    MEDIFLOW_WA_HOSPITAL_TEMPLATE?: string;
    MEDIFLOW_WA_ACCEPT_TEMPLATE?: string;
    MEDIFLOW_WA_COMPLETE_TEMPLATE?: string;
    BUCKET?: R2Bucket;
  }
}
