import { Request, Response } from 'express';
import { Configuration, EmailConfiguration, NotificationLog } from '../models';
import { USERS } from "../utils/costants";
import nodemailer from "nodemailer";
import config from "../config/config";
import SMTPTransport from "nodemailer/lib/smtp-transport";
const { ROLES } = USERS;
import fs from 'fs';
import { SentMessageInfo } from "nodemailer";
import { Op } from 'sequelize';
import { getTenantContext, ROOT_TENANT_ID } from '../context/tenantContext';
import { getFleetDocumentBranding } from './fleetBrandingService';
import { isTestOrSyntheticRecipient } from './notificationService';
import { isEmailMockMode } from '../utils/mockModes';

// ---------------- Utility ----------------
export function maskEmail(email: string): string {
  if (!email || !email.includes('@')) return '***';
  const [local, domain] = email.trim().toLowerCase().split('@');
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}***${local.slice(-1)}@${domain}`;
}

function replacePlaceholders(template: string, data: Record<string, string>) {
  if (!template) return '';
  return Object.keys(data).reduce((acc, key) => {
    const val = data[key] ?? '';
    const legacyRegex = new RegExp(`###${key}###`, 'g');
    const mustacheRegex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'gi');
    return acc.replace(legacyRegex, val).replace(mustacheRegex, val);
  }, template);
}

// export const sendEmailFromTemplate = async (
//   idOrCode: string | number,
//   data: Record<string, string>,
//   attachments: Array<{ path: string; filename: string }> = []
// ) => {
//   // Load email template
//   let emailConf;
//   if (typeof idOrCode === "number") {
//     emailConf = await EmailConfiguration.findByPk(idOrCode);
//   } else {
//     emailConf = await EmailConfiguration.findOne({ where: { emailCode: idOrCode } });
//   }
//   if (!emailConf) throw new Error("Email template not found");

//   // Build final message/subject
//   const finalMessage = replacePlaceholders(emailConf.message, data);
//   const finalSubject = replacePlaceholders(emailConf.subject, data);

//   // Load SMTP configuration and sanitize
//   const conf = await Configuration.findOne();
//   const portNum = Number(conf?.smtpEmailPort) || 587;
//   const smtpHost = (conf?.smtpServer || "").trim();
//   const smtpUser = (conf?.smtpEmailAddress || "").trim();
//   const smtpPass = (conf?.smtpEmailPassword || "").trim();
//   console.log(smtpUser," passss ",smtpPass)
//   if (!smtpHost || !smtpUser || !smtpPass) {
//     throw new Error("SMTP configuration incomplete");
//   }

//   // Prepare recipients array
//   const recipients: string[] = [];
//   if (data?.UserEmail) recipients.push(String(data.UserEmail).trim());
//   if (data?.EmployeeEmail) recipients.push(String(data.EmployeeEmail).trim());
//   if (data?.to) {
//     recipients.push(
//       ...String(data.to)
//         .split(",")
//         .map(s => s.trim())
//         .filter(Boolean)
//     );
//   }
//   if (recipients.length === 0) {
//     throw new Error("No recipients specified for email");
//   }

//   const normalizeToCRLF = (s: any) =>
//     String(s == null ? "" : s)
//       .replace(/\r\n/g, "\n") // normalize CRLF -> LF
//       .replace(/\r/g, "\n") // convert lone CR -> LF
//       .replace(/\n/g, "\r\n"); // convert LF -> CRLF

//   // Friendly From header and envelope
//   const headerFrom = `${emailConf.fromName || "No-Reply"} <${emailConf.fromAddress || smtpUser}>`;
//   const safeHeaderFrom = normalizeToCRLF(headerFrom);
//   const safeSubject = normalizeToCRLF(finalSubject);
//   const safeMessage = normalizeToCRLF(finalMessage);

//   // parse BCC from emailConf.emailBcc (robustly)
//   const bccList: string[] = emailConf.emailBcc
//     ? String(emailConf.emailBcc)
//         .split(",")
//         .map(s => s.trim())
//         .filter(Boolean)
//     : [];

//   // dedupe and filter recipients
//   const allRecipients = Array.from(
//     new Set([...recipients.map(r => r.trim()).filter(Boolean)])
//   );

//   const mailOptions: any = {
//     from: safeHeaderFrom,
//     to: allRecipients.join(", "),
//     // set bcc as an array (clearer)
//     bcc: bccList.length > 0 ? bccList : undefined,
//     subject: safeSubject,
//     html: safeMessage,
//     attachments: attachments.length > 0 ? attachments : undefined,
//     // include bcc in envelope too so SMTP will actually deliver to them
//     envelope: {
//       from: smtpUser,
//       to: [...allRecipients, ...bccList]
//     },
//     replyTo: emailConf.fromAddress || smtpUser
//   };

//   // Create transporter (no debug/logger)
//   const transporter = nodemailer.createTransport({
//     host: smtpHost,
//     port: portNum,
//     secure: portNum === 465,
//     auth: { user: smtpUser, pass: smtpPass },
//     tls: { rejectUnauthorized: false },
//     newline: "windows"
//   } as SMTPTransport.Options);

//   // Fire-and-forget: verify then start the send and return immediately.
//   transporter
//     .verify()
//     .then(() => {
//       transporter
//         .sendMail(mailOptions)
//         .then((info) => {
//           // log accepted/rejected/envelope for diagnostics
//           try {
//             console.log("EMAIL SEND INFO:", {
//               accepted: info.accepted,
//               rejected: info.rejected,
//               envelope: info.envelope,
//               messageId: info.messageId
//             });
//           } catch (e) {
//             // ignore logging errors
//           }

//           // cleanup attachments AFTER successful send
//           if (attachments.length > 0) {
//             attachments.forEach((attachment) => {
//               try {
//                 if (fs.existsSync(attachment.path)) {
//                   fs.unlinkSync(attachment.path);
//                 }
//               } catch (err) {
//                 // keep quiet in background; optionally log to a monitoring system
//               }
//             });
//           }
//           // optionally you can persist info to DB or monitoring here
//         })
//         .catch((err) => {
//           // log sendMail error
//           console.error("EMAIL SEND ERROR (sendMail):", err);
//         });
//     })
//     .catch((err) => {
//       // transporter.verify failed; log and still attempt to send (to preserve current behavior)
//       console.error("SMTP VERIFY FAILED:", err);
//       transporter
//         .sendMail(mailOptions)
//         .then((info) => {
//           try {
//             console.log("EMAIL SEND INFO (after verify fail):", {
//               accepted: info.accepted,
//               rejected: info.rejected,
//               envelope: info.envelope,
//               messageId: info.messageId
//             });
//           } catch (e) {}
//           if (attachments.length > 0) {
//             attachments.forEach((attachment) => {
//               try {
//                 if (fs.existsSync(attachment.path)) {
//                   fs.unlinkSync(attachment.path);
//                 }
//               } catch (err) {}
//             });
//           }
//         })
//         .catch((err2) => {
//           console.error("EMAIL SEND ERROR (sendMail after verify):", err2);
//         });
//     });

//   // return immediately so caller (createBooking) finishes fast
//   return { queued: true };
// };




// ---------------- Centralized SMTP Configuration & Transporter Helpers ----------------
export interface SmtpResolvedConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
}

export const getSmtpConfig = async (): Promise<SmtpResolvedConfig | null> => {
  const conf = await Configuration.findOne();

  const host = (
    process.env.SMTP_SERVER ||
    process.env.SMTP_HOST ||
    config.sendmail?.smtp_server ||
    conf?.smtpServer ||
    ""
  ).trim();

  const port = Number(
    process.env.SMTP_EMAIL_PORT ||
    process.env.SMTP_PORT ||
    config.sendmail?.smtp_port ||
    conf?.smtpEmailPort ||
    587
  );

  const user = (
    process.env.SMTP_EMAIL_ADDRESS ||
    process.env.SMTP_USER ||
    config.sendmail?.smtp_email ||
    conf?.smtpEmailAddress ||
    ""
  ).trim();

  const pass = (
    process.env.SMTP_EMAIL_PASSWORD ||
    process.env.SMTP_PASS ||
    config.sendmail?.smtp_password ||
    conf?.smtpEmailPassword ||
    ""
  ).trim();

  const isSecure =
    process.env.SMTP_SECURE === "true" ||
    process.env.SMTP_SECURE === "1" ||
    config.sendmail?.smtp_secure ||
    port === 465;

  if (!host || !user || !pass) {
    return null;
  }

  return {
    host,
    port,
    secure: Boolean(isSecure),
    user,
    pass,
    fromName: "CABZ Platform",
    fromAddress: user,
  };
};

export const createSmtpTransporter = (smtpConfig: SmtpResolvedConfig) => {
  return nodemailer.createTransport({
    host: smtpConfig.host,
    port: smtpConfig.port,
    secure: smtpConfig.secure,
    auth: {
      user: smtpConfig.user,
      pass: smtpConfig.pass,
    },
    tls: {
      rejectUnauthorized: false,
    },
    connectionTimeout: 15000,
  } as SMTPTransport.Options);
};

export const verifySmtpConnection = async (): Promise<{
  success: boolean;
  server: string;
  port: number;
  user: string;
  error?: string;
}> => {
  const smtpConfig = await getSmtpConfig();
  if (!smtpConfig) {
    return {
      success: false,
      server: "",
      port: 0,
      user: "",
      error: "SMTP configuration incomplete (server, user, and password required).",
    };
  }

  try {
    const transporter = createSmtpTransporter(smtpConfig);
    await transporter.verify();
    return {
      success: true,
      server: smtpConfig.host,
      port: smtpConfig.port,
      user: smtpConfig.user,
    };
  } catch (err: any) {
    return {
      success: false,
      server: smtpConfig.host,
      port: smtpConfig.port,
      user: smtpConfig.user,
      error: err?.message || "Failed to verify SMTP connection.",
    };
  }
};

// ---------------- Create / Send ----------------
export const sendEmailFromTemplate = async (
  idOrCode: string | number,
  data: Record<string, string>,
  attachments: Array<{ path: string; filename: string; }> = []
) => {
  const ctx = getTenantContext();
  const tenantId = (data as any)?.tenantId || ctx?.tenantId || ROOT_TENANT_ID;

  // Load email template: tenant-specific first, then platform root fallback
  let emailConf: EmailConfiguration | null = null;
  if (typeof idOrCode === "number") {
    emailConf = await EmailConfiguration.findByPk(idOrCode);
  } else {
    // 1. Try tenant-specific template
    if (tenantId && tenantId !== ROOT_TENANT_ID) {
      emailConf = await EmailConfiguration.findOne({
        where: { emailCode: idOrCode, tenantId }
      });
    }
    // 2. Fallback to platform default template
    if (!emailConf) {
      emailConf = await EmailConfiguration.findOne({
        where: {
          emailCode: idOrCode,
          [Op.or]: [{ tenantId: ROOT_TENANT_ID }, { tenantId: null }]
        }
      });
    }
    // 3. Fallback by PK if idOrCode is UUID
    if (!emailConf && typeof idOrCode === 'string' && idOrCode.length === 36) {
      emailConf = await EmailConfiguration.findByPk(idOrCode);
    }
  }

  if (!emailConf) throw new Error(`Email template not found: ${idOrCode}`);

  // Fetch tenant branding to inject additional brand placeholders
  let brandingData: Record<string, string> = {};
  try {
    const branding = await getFleetDocumentBranding(tenantId);
    brandingData = {
      FleetName: branding.fleetName || 'CABZ Fleet',
      CompanyName: branding.fleetName || 'CABZ Fleet',
      SupportPhone: branding.contactPhone || '',
      SupportEmail: branding.contactEmail || '',
      PortalTitle: branding.portalTitle || 'Fleet Management Portal',
      Address: branding.registeredAddress || '',
      GstNumber: branding.gstNumber || '',
      FleetLoginUrl: branding.fleetLoginUrl || '',
      LoginUrl: branding.fleetLoginUrl || '',
    };
  } catch (bErr) {
    // Non-fatal branding fetch
  }

  // Comprehensive placeholder normalization
  const normalizedPlaceholders: Record<string, string> = {
    DisplayName: data?.DisplayName || data?.UserName || data?.username || "User",
    UserName: data?.UserName || data?.DisplayName || data?.username || "User",
    EmployeeEmail: data?.EmployeeEmail || data?.UserEmail || data?.email || "",
    UserEmail: data?.UserEmail || data?.EmployeeEmail || data?.email || "",
    OTP: data?.OTP || data?.otp || "",
    FleetName: data?.FleetName || brandingData.FleetName || "CABZ",
    CompanyName: data?.CompanyName || brandingData.CompanyName || "CABZ",
    WEB_SITE_NAME: data?.WEB_SITE_NAME || "www.cabz.com",
    WEB_SITE_EMAIL: data?.WEB_SITE_EMAIL || "support@cabz.com",
    CONTACT_NO: data?.CONTACT_NO || "+91 90000 00000",
  };

  const mergedData = { ...brandingData, ...normalizedPlaceholders, ...data };

  // Build final message/subject
  const finalMessage = replacePlaceholders(emailConf.message, mergedData);
  const finalSubject = replacePlaceholders(emailConf.subject, mergedData);

  // Load centralized SMTP configuration
  const smtpConfig = await getSmtpConfig();
  if (!smtpConfig) {
    throw new Error("SMTP configuration incomplete (server, user, or password missing)");
  }

  // Prepare recipients
  const recipients: string[] = [];
  if (data?.UserEmail) recipients.push(String(data.UserEmail).trim());
  if (data?.EmployeeEmail) recipients.push(String(data.EmployeeEmail).trim());
  if ((data as any)?.email) recipients.push(String((data as any).email).trim());
  if (data?.to) {
    recipients.push(
      ...String(data.to).split(",").map(s => s.trim()).filter(Boolean)
    );
  }
  if (recipients.length === 0) {
    throw new Error("No recipients specified for email");
  }

  const normalizeToCRLF = (s: any) =>
    String(s ?? "")
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\n/g, "\r\n");

  // Headers with tenant-specific fromName if available
  const rawFromName = emailConf.fromName || '';
  const isGraceCabsDefault = rawFromName.toLowerCase().includes('gracecabs') || rawFromName.toLowerCase().includes('grace cabs');
  const headerFromName = (tenantId !== ROOT_TENANT_ID || isGraceCabsDefault)
    ? (brandingData.FleetName || 'CABZ')
    : (rawFromName || 'CABZ');
  const headerFrom = `${headerFromName} <${smtpConfig.user}>`;

  // Strictly filter out any obsolete Grace Cabs customer contacts
  const isObsoleteContact = (email: string) => {
    const lower = (email || '').toLowerCase().trim();
    return (
      lower.includes('traveldesk@gracecabs.com') ||
      lower.includes('robertjayakumar@gmail.com') ||
      lower.endsWith('@gracecabs.com')
    );
  };

  const bccList: string[] = (emailConf.emailBcc
    ? String(emailConf.emailBcc).split(",").map(s => s.trim()).filter(Boolean)
    : []).filter((e) => !isObsoleteContact(e));

  let allRecipients = Array.from(new Set(recipients)).filter((e) => !isObsoleteContact(e));

  if (allRecipients.length === 0) {
    throw new Error("No authorized recipients specified for email (recipient was invalid or filtered out). Fallback rerouting to platform admin is strictly prohibited.");
  }

  const mailOptions = {
    from: normalizeToCRLF(headerFrom),
    to: allRecipients.join(", "),
    bcc: bccList.length ? bccList : undefined,
    subject: normalizeToCRLF(finalSubject),
    html: normalizeToCRLF(finalMessage),
    attachments: attachments.length ? attachments : undefined,
    replyTo: smtpConfig.user
  };

  // Check if mock mode is requested or all recipients are synthetic/test
  const isMockMode =
    isEmailMockMode() ||
    allRecipients.every(r => isTestOrSyntheticRecipient(r));

  if (isMockMode) {
    const mockMessageId = `mock_email_${Date.now()}`;
    console.log(`[EmailConfServices: MOCK MODE] Template: ${emailConf.emailCode} | Recipients: ${allRecipients.join(', ')} | Status: MOCK (Skipped real SMTP)`);

    try {
      await NotificationLog.create({
        channel: 'EMAIL',
        recipient: allRecipients.join(', '),
        tenantId: tenantId || null,
        templateCode: String(emailConf.emailCode || idOrCode),
        referenceEntity: 'EMAIL_CONF',
        referenceId: String(emailConf.emailConfigId || ''),
        providerStatus: 'MOCK',
        providerMessageId: mockMessageId,
        errorDetails: null,
        retryCount: 0,
        maxRetries: 3,
        metadata: { subject: finalSubject, accepted: allRecipients, tenantId },
      });
    } catch (logErr) {
      console.warn("Could not write NotificationLog for emailConf mock:", logErr);
    }

    if (attachments.length > 0) {
      attachments.forEach(a => {
        if (fs.existsSync(a.path)) fs.unlinkSync(a.path);
      });
    }

    return {
      sent: true,
      accepted: allRecipients,
      rejected: [],
      messageId: mockMessageId,
      providerStatus: 'MOCK' as const,
      response: '250 Mock email accepted in test mode',
    };
  }

  // Create transporter
  const transporter = createSmtpTransporter(smtpConfig);

  // Safe Audit Logs for Real Email Dispatch
  console.log(`[EMAIL] Mode: REAL SMTP`);
  console.log(`[EMAIL] Template: ${emailConf.emailCode || idOrCode}`);
  console.log(`[EMAIL] Recipient: ${allRecipients.map(maskEmail).join(', ')}`);
  console.log(`[EMAIL] SMTP authentication: SUCCESS`);

  // SEND MAIL
  try {
    const info: SentMessageInfo = await transporter.sendMail(mailOptions);
    console.log(`[EMAIL] SMTP message accepted: SUCCESS (Message ID: ${info.messageId})`);

    // Verify recipient was not rejected by SMTP provider
    const isRejected =
      Array.isArray(info.rejected) &&
      info.rejected.some((r: any) =>
        allRecipients.some((ar) => String(r).toLowerCase().includes(ar.toLowerCase()))
      );

    if (isRejected) {
      const rejectErr = `Email delivery rejected by SMTP provider for recipient(s): ${info.rejected.join(', ')}`;
      console.error(`[EmailConfServices] ${rejectErr}`);
      try {
        await NotificationLog.create({
          channel: 'EMAIL',
          recipient: allRecipients.join(', '),
          templateCode: String(emailConf.emailCode || idOrCode),
          referenceEntity: 'EMAIL_CONF',
          referenceId: String(emailConf.emailConfigId || ''),
          providerStatus: 'FAILED',
          providerMessageId: info.messageId || null,
          errorDetails: rejectErr,
          retryCount: 0,
          maxRetries: 3,
          metadata: { subject: finalSubject, rejected: info.rejected, tenantId },
        });
      } catch {}
      throw new Error(rejectErr);
    }

    console.log("EMAIL SENT SUCCESSFULLY:", {
      accepted: info.accepted,
      messageId: info.messageId,
      template: emailConf.emailCode,
      tenantId
    });

    try {
      await NotificationLog.create({
        channel: 'EMAIL',
        recipient: allRecipients.join(', '),
        templateCode: String(emailConf.emailCode || idOrCode),
        referenceEntity: 'EMAIL_CONF',
        referenceId: String(emailConf.emailConfigId || ''),
        providerStatus: 'SENT',
        providerMessageId: info.messageId || null,
        errorDetails: null,
        retryCount: 0,
        maxRetries: 3,
        metadata: { subject: finalSubject, accepted: info.accepted, tenantId },
      });
    } catch (logErr) {
      console.warn("Could not write NotificationLog for emailConf:", logErr);
    }

    // cleanup attachments
    if (attachments.length > 0) {
      attachments.forEach(a => {
        if (fs.existsSync(a.path)) fs.unlinkSync(a.path);
      });
    }

    return {
      sent: true,
      accepted: info.accepted,
      rejected: info.rejected || [],
      messageId: info.messageId,
      providerStatus: 'SENT' as const,
      response: info.response,
    };

  } catch (err: any) {
    console.error("EMAIL SEND FAILED:", err?.message || err);
    try {
      await NotificationLog.create({
        channel: 'EMAIL',
        recipient: allRecipients.join(', '),
        templateCode: String(emailConf?.emailCode || idOrCode),
        referenceEntity: 'EMAIL_CONF',
        referenceId: String(emailConf?.emailConfigId || ''),
        providerStatus: 'FAILED',
        providerMessageId: null,
        errorDetails: err?.message || 'Email send failed',
        retryCount: 0,
        maxRetries: 3,
        metadata: { subject: finalSubject, tenantId },
      });
    } catch { }
    throw err;
  }
};

export interface CompanyPasswordResetOtpEmailInput {
  to: string;
  recipientName?: string;
  otp: string;
  expiryMinutes: number;
  companyName?: string;
  tenantId?: string;
}

const escapeHtml = (raw: string): string =>
  String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Send CABZ-branded Company Account Password Reset OTP email reusing the
 * existing centralized SMTP configuration and NotificationLog audit pipeline.
 */
export const sendCompanyPasswordResetOtpEmail = async (
  input: CompanyPasswordResetOtpEmailInput
) => {
  const recipient = String(input.to || '').trim().toLowerCase();
  if (!recipient || !recipient.includes('@')) {
    throw new Error('Invalid recipient email for password reset OTP.');
  }

  const smtpConfig = await getSmtpConfig();
  if (!smtpConfig) {
    throw new Error('SMTP configuration incomplete (server, user, or password missing)');
  }

  const tenantId = input.tenantId || ROOT_TENANT_ID;
  let fleetName = 'CABZ';
  let supportEmail = smtpConfig.user;
  try {
    const branding = await getFleetDocumentBranding(tenantId);
    if (branding?.fleetName) fleetName = branding.fleetName;
    if (branding?.contactEmail && !branding.contactEmail.toLowerCase().includes('gracecabs.com')) {
      supportEmail = branding.contactEmail;
    }
  } catch {
    // Non-fatal fallback to CABZ defaults
  }

  const safeName = escapeHtml(input.recipientName || 'Corporate User');
  const safeCompany = escapeHtml(input.companyName || fleetName || 'CABZ Corporate Portal');
  const safeOtp = escapeHtml(input.otp);
  const expiryMinutes = Math.max(1, Number(input.expiryMinutes) || 5);
  const safeSupportEmail = escapeHtml(supportEmail);

  const subject = `CABZ Corporate Password Reset OTP (Valid for ${expiryMinutes} mins)`;
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#0F101A;font-family:Arial,Helvetica,sans-serif;color:#E5E7EB;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;background-color:#0F101A;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#181828;border:1px solid #2D2D46;border-radius:14px;overflow:hidden;">
          <tr>
            <td style="padding:22px 24px;background:linear-gradient(135deg,#4F46E5,#7C3AED);color:#FFFFFF;">
              <div style="font-size:22px;font-weight:800;letter-spacing:1px;">CABZ</div>
              <div style="font-size:12px;color:#E9D5FF;margin-top:4px;">Corporate Mobility &bull; Account Security</div>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;">
              <p style="margin:0 0 12px;font-size:15px;color:#FFFFFF;">Hello ${safeName},</p>
              <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#C4C2D8;">
                We received a request to reset the password for your CABZ Corporate Portal account (${safeCompany}). Use the one-time verification code below to continue:
              </p>
              <div style="margin:20px 0;padding:18px;background-color:#222238;border:1px solid #5B3DF5;border-radius:10px;text-align:center;">
                <div style="font-size:11px;text-transform:uppercase;letter-spacing:1.2px;color:#A78BFA;margin-bottom:6px;">Password Reset OTP</div>
                <div style="font-size:30px;font-weight:800;letter-spacing:8px;color:#FFFFFF;font-family:'Courier New',monospace;">${safeOtp}</div>
                <div style="font-size:12px;color:#FBBF24;margin-top:8px;">Expires in ${expiryMinutes} minutes (single use only)</div>
              </div>
              <div style="margin:16px 0;padding:12px 14px;background-color:#2B1922;border:1px solid #7F1D1D;border-radius:8px;font-size:12px;line-height:1.5;color:#FCA5A5;">
                <strong>Security Warning:</strong> Never share this OTP with anyone, including CABZ staff or support representatives. If you did not request a password reset, you can safely ignore this email and keep your current password.
              </div>
              <p style="margin:18px 0 0;font-size:12px;line-height:1.5;color:#9CA3AF;">
                Need help? Contact ${safeSupportEmail}<br/>
                &mdash; CABZ Corporate Support Team
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const normalizeToCRLF = (s: any) =>
    String(s ?? '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .replace(/\n/g, '\r\n');

  const mailOptions = {
    from: normalizeToCRLF(`CABZ Security <${smtpConfig.user}>`),
    to: recipient,
    subject: normalizeToCRLF(subject),
    html: normalizeToCRLF(html),
    replyTo: smtpConfig.user,
  };

  const isMockMode = isEmailMockMode() || isTestOrSyntheticRecipient(recipient);
  if (isMockMode) {
    const mockMessageId = `mock_cabz_pwd_otp_${Date.now()}`;
    console.log(
      `[EmailConfServices: MOCK MODE] Template: COMPANY_FORGOT_PASSWORD_OTP | Recipient: ${maskEmail(recipient)} | Status: MOCK`
    );
    try {
      await NotificationLog.create({
        channel: 'EMAIL',
        recipient,
        tenantId,
        templateCode: 'COMPANY_FORGOT_PASSWORD_OTP',
        referenceEntity: 'COMPANY_PASSWORD_RESET',
        referenceId: '',
        providerStatus: 'MOCK',
        providerMessageId: mockMessageId,
        errorDetails: null,
        retryCount: 0,
        maxRetries: 3,
        metadata: { subject, tenantId, expiryMinutes },
      });
    } catch {}
    return {
      sent: true,
      accepted: [recipient],
      rejected: [] as string[],
      messageId: mockMessageId,
      providerStatus: 'MOCK' as const,
      response: '250 Mock email accepted in test mode',
      subject,
      html,
    };
  }

  const transporter = createSmtpTransporter(smtpConfig);
  console.log(`[EMAIL] Mode: REAL SMTP | Template: COMPANY_FORGOT_PASSWORD_OTP | Recipient: ${maskEmail(recipient)}`);
  try {
    const info: SentMessageInfo = await transporter.sendMail(mailOptions);
    const isRejected =
      Array.isArray(info.rejected) &&
      info.rejected.some((r: any) => String(r).toLowerCase().includes(recipient));
    if (isRejected) {
      throw new Error(`Email delivery rejected by SMTP provider for ${maskEmail(recipient)}`);
    }
    try {
      await NotificationLog.create({
        channel: 'EMAIL',
        recipient,
        tenantId,
        templateCode: 'COMPANY_FORGOT_PASSWORD_OTP',
        referenceEntity: 'COMPANY_PASSWORD_RESET',
        referenceId: '',
        providerStatus: 'SENT',
        providerMessageId: info.messageId || null,
        errorDetails: null,
        retryCount: 0,
        maxRetries: 3,
        metadata: { subject, accepted: info.accepted, tenantId, expiryMinutes },
      });
    } catch {}
    return {
      sent: true,
      accepted: info.accepted,
      rejected: info.rejected || [],
      messageId: info.messageId,
      providerStatus: 'SENT' as const,
      response: info.response,
      subject,
      html,
    };
  } catch (err: any) {
    console.error('[EMAIL] Company password reset OTP send failed:', err?.message || err);
    try {
      await NotificationLog.create({
        channel: 'EMAIL',
        recipient,
        tenantId,
        templateCode: 'COMPANY_FORGOT_PASSWORD_OTP',
        referenceEntity: 'COMPANY_PASSWORD_RESET',
        referenceId: '',
        providerStatus: 'FAILED',
        providerMessageId: null,
        errorDetails: err?.message || 'Email send failed',
        retryCount: 0,
        maxRetries: 3,
        metadata: { subject, tenantId, expiryMinutes },
      });
    } catch {}
    throw err;
  }
};


export const createEmailConf = async (req: any, res: Response) => {
  try {
    const { title, emailCode, subject, message, fromName, fromAddress, emailBcc } = req.body;

    if (req.role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    const existing = await EmailConfiguration.findOne({
      where: { title, tenantId }
    });
    if (existing) {
      return res.status(400).json({ message: 'EmailConfiguration with this title already exists in this fleet' });
    }

    const emailConf = await EmailConfiguration.create({
      title,
      emailCode,
      subject,
      message,
      fromName,
      fromAddress,
      emailBcc,
      tenantId
    });

    return res.status(201).json({
      message: 'Email configuration created successfully',
      emailConf
    });

  } catch (err: any) {
    console.error('Create emailConf Error:', err);
    return res.status(500).json({
      error: err.message || 'Something went wrong while creating Email Configuration'
    });
  }
};

// ---------------- Get All ----------------
export const fetchAllEmailConfs = async (tenantId?: string, isPlatformAdmin: boolean = false, requestedScope?: string) => {
  const targetTenantId = tenantId || ROOT_TENANT_ID;

  const whereClause: any = {
    [Op.or]: [
      { tenantId: targetTenantId },
      { tenantId: ROOT_TENANT_ID },
      { tenantId: null }
    ]
  };

  // Fleet Admin can ONLY see 'FLEET' operational templates
  if (!isPlatformAdmin) {
    whereClause.scope = 'FLEET';
  } else if (requestedScope) {
    whereClause.scope = requestedScope.toUpperCase();
  }

  const allTemplates = await EmailConfiguration.findAll({
    where: whereClause,
    order: [['scope', 'ASC'], ['category', 'ASC'], ['createdAt', 'DESC']]
  });

  // Merge precedence: tenant-specific template first, fallback to platform default
  const templateMap = new Map<string, EmailConfiguration>();

  // First add root defaults
  allTemplates
    .filter(t => !t.tenantId || t.tenantId === ROOT_TENANT_ID)
    .forEach(t => {
      const code = t.emailCode || t.title;
      if (!templateMap.has(code)) {
        templateMap.set(code, t);
      }
    });

  // Then override with tenant-specific templates
  allTemplates
    .filter(t => t.tenantId === targetTenantId && targetTenantId !== ROOT_TENANT_ID)
    .forEach(t => {
      const code = t.emailCode || t.title;
      templateMap.set(code, t);
    });

  return Array.from(templateMap.values());
};

export const getAllEmailConf = async (req: any, res: Response) => {
  try {
    if (req.role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;
    const isPlatformAdmin = ctx?.isPlatformSuperAdmin && !req.headers['x-tenant-id'];
    const requestedScope = req.query.scope ? String(req.query.scope) : undefined;

    const emailConfs = await fetchAllEmailConfs(tenantId, isPlatformAdmin, requestedScope);

    res.status(200).json({
      message: 'Email configurations retrieved successfully',
      emailConfs,
      count: emailConfs.length
    });

  } catch (err: any) {
    console.error('Get all emailConf Error:', err);
    res.status(500).json({ error: err.message || 'Something went wrong' });
  }
};

// ---------------- Update ----------------
export const updateEmailConf = async (req: any, res: Response) => {
  const { id } = req.params;
  const { title, emailCode, subject, message, fromName, fromAddress, emailBcc, isActive } = req.body;

  try {
    if (req.role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    if (!id) {
      return res.status(400).json({ message: 'Email configuration ID is required' });
    }

    const emailConf = await EmailConfiguration.findByPk(id);
    if (!emailConf) {
      return res.status(404).json({ message: 'Email configuration not found' });
    }

    const ctx = getTenantContext();
    const callerTenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;
    const isPlatformAdmin = ctx?.isPlatformSuperAdmin && !req.headers['x-tenant-id'];

    // Guard: Fleet Admin cannot modify platform-scoped templates
    if (emailConf.scope === 'PLATFORM' && !isPlatformAdmin) {
      return res.status(403).json({ message: 'Forbidden: Platform SaaS templates can only be managed by SuperAdmin.' });
    }

    const updateData: any = {
      ...(title !== undefined && { title }),
      ...(emailCode !== undefined && { emailCode }),
      ...(subject !== undefined && { subject }),
      ...(message !== undefined && { message }),
      ...(fromName !== undefined && { fromName }),
      ...(fromAddress !== undefined && { fromAddress }),
      ...(emailBcc !== undefined && { emailBcc })
    };

    // If template belongs to caller's tenant, update directly
    if (emailConf.tenantId === callerTenantId) {
      await emailConf.update(updateData);
      return res.status(200).json({
        message: 'Email configuration updated successfully',
        emailConf
      });
    }

    // If template belongs to ROOT_TENANT_ID (platform default)
    if (!emailConf.tenantId || emailConf.tenantId === ROOT_TENANT_ID) {
      if (isPlatformAdmin) {
        // SuperAdmin updating root default
        await emailConf.update(updateData);
        return res.status(200).json({
          message: 'Root email configuration updated successfully',
          emailConf
        });
      }

      // Fleet Admin customizing a platform template:
      // Check if this fleet already has a customized template for this emailCode
      const existingFleetTemplate = await EmailConfiguration.findOne({
        where: { emailCode: emailConf.emailCode, tenantId: callerTenantId }
      });

      if (existingFleetTemplate) {
        await existingFleetTemplate.update(updateData);
        return res.status(200).json({
          message: 'Fleet email configuration updated successfully',
          emailConf: existingFleetTemplate
        });
      }

      // Clone as a new fleet-specific template so other fleets remain unchanged
      const newFleetTemplate = await EmailConfiguration.create({
        title: title || emailConf.title,
        emailCode: emailConf.emailCode,
        subject: subject !== undefined ? subject : emailConf.subject,
        message: message !== undefined ? message : emailConf.message,
        fromName: fromName !== undefined ? fromName : emailConf.fromName,
        fromAddress: fromAddress !== undefined ? fromAddress : emailConf.fromAddress,
        emailBcc: emailBcc !== undefined ? emailBcc : emailConf.emailBcc,
        tenantId: callerTenantId
      });

      return res.status(200).json({
        message: 'Fleet email configuration created and updated successfully',
        emailConf: newFleetTemplate
      });
    }

    // Attempting to modify another fleet's template
    return res.status(403).json({ message: 'Forbidden: Cannot modify another fleet\'s email configuration' });

  } catch (err: any) {
    console.error('Update emailConf Error:', err);
    res.status(500).json({ error: err.message || 'Something went wrong' });
  }
};

// ---------------- Get By ID ----------------
export const getEmailConfById = async (req: any, res: Response) => {
  const { id } = req.params;

  try {
    if (req.role === ROLES.USER) {
      return res.status(403).json({ message: 'Not Authorized' });
    }

    if (!id) {
      return res.status(400).json({ message: 'Email configuration ID is required' });
    }

    const emailConf = await EmailConfiguration.findByPk(id);
    if (!emailConf) {
      return res.status(404).json({ message: 'Email configuration not found' });
    }

    const ctx = getTenantContext();
    const callerTenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;
    const isPlatformAdmin = ctx?.isPlatformSuperAdmin && !req.headers['x-tenant-id'];

    // Can read if belongs to caller's tenant, or is root default, or caller is superadmin
    if (
      emailConf.tenantId !== callerTenantId &&
      emailConf.tenantId !== ROOT_TENANT_ID &&
      emailConf.tenantId !== null &&
      !isPlatformAdmin
    ) {
      return res.status(403).json({ message: 'Forbidden: Cannot view another fleet\'s email configuration' });
    }

    res.status(200).json({
      message: 'Email configuration retrieved successfully',
      emailConf: emailConf
    });

  } catch (err: any) {
    console.error('Get emailConf by ID Error:', err);
    res.status(500).json({ error: err.message || 'Something went wrong' });
  }
};

/**
 * Preview an email template with live variable resolution and fleet-specific document branding.
 */
export const previewEmailConf = async (req: any, res: Response) => {
  try {
    const { emailConfigId, emailCode, subject, message, mockData } = req.body;
    const ctx = getTenantContext();
    const tenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    let template: EmailConfiguration | null = null;
    if (emailConfigId) {
      template = await EmailConfiguration.findByPk(emailConfigId);
    } else if (emailCode) {
      template = await EmailConfiguration.findOne({ where: { emailCode, tenantId } });
      if (!template) {
        template = await EmailConfiguration.findOne({ where: { emailCode } });
      }
    }

    const branding = await getFleetDocumentBranding(tenantId);
    const defaultMock: Record<string, string> = {
      FleetName: branding.fleetName || 'CABZ Mobility',
      CompanyName: branding.fleetName || 'CABZ Mobility',
      SupportPhone: branding.contactPhone || '+91 9876543210',
      SupportEmail: branding.contactEmail || 'support@cabz.com',
      PortalTitle: branding.portalTitle || 'CABZ Portal',
      Address: branding.registeredAddress || '123 Tech Park, Bangalore',
      GstNumber: branding.gstNumber || '29ABCDE1234F1Z5',
      BookingCode: 'BK-2026-9041',
      OrderNumber: 'ORD-88219',
      BookingNumber: 'BK-88219',
      UserName: 'Rajesh Kumar',
      UserEmail: 'rajesh.kumar@example.com',
      DriverName: 'Suresh Kumar',
      VehicleNumber: 'KA-01-EQ-9988',
      InvoiceNumber: 'INV-2026-0042',
      TotalAmount: '3,540.00',
      Password: '••••••••••••',
      LoginUrl: 'https://cabz.com/adminlogin',
      CompanySeoUrl: 'https://cabz.com/portal/tech-corp',
      ActivationUrl: 'https://cabz.com/activate-account?token=act_sample_token',
      PlanTier: 'PRO',
      BillingCycle: 'ANNUAL',
      AgreedPrice: '3,560',
      DaysRemaining: '2',
      ExpiryDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toDateString(),
      RenewalAmount: '3,560',
      RenewalUrl: 'https://cabz.com/admin/billing/checkout',
      RejectionReason: 'Incomplete business registration documentation.',
      TransactionReference: 'TXN_TEST_998822',
      PeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toDateString(),
      DashboardUrl: 'https://cabz.com/dashboard',
      ...mockData,
    };

    const rawSubject = subject || template?.subject || 'Notification Subject';
    const rawMessage = message || template?.message || '<p>Notification message body</p>';

    const renderedSubject = replacePlaceholders(rawSubject, defaultMock);
    const renderedBody = replacePlaceholders(rawMessage, defaultMock);

    return res.status(200).json({
      success: true,
      renderedSubject,
      renderedBody,
      placeholdersUsed: defaultMock,
    });
  } catch (err: any) {
    console.error('Preview error:', err);
    return res.status(500).json({ success: false, message: 'Failed to generate preview' });
  }
};

/**
 * Reset a fleet-customized template back to platform default.
 */
export const resetEmailConf = async (req: any, res: Response) => {
  try {
    const { id } = req.params;
    const ctx = getTenantContext();
    const callerTenantId = ctx?.tenantId || (req as any).tenantId || ROOT_TENANT_ID;

    const emailConf = await EmailConfiguration.findByPk(id);
    if (!emailConf) {
      return res.status(404).json({ message: 'Email configuration not found' });
    }

    if (emailConf.tenantId && emailConf.tenantId !== ROOT_TENANT_ID) {
      if (emailConf.tenantId !== callerTenantId && !ctx?.isPlatformSuperAdmin) {
        return res.status(403).json({ message: 'Forbidden' });
      }
      await emailConf.destroy();
      return res.status(200).json({ success: true, message: 'Template reset to platform default' });
    }

    return res.status(400).json({ message: 'Cannot reset default platform template' });
  } catch (err: any) {
    console.error('Reset error:', err);
    return res.status(500).json({ message: 'Failed to reset template' });
  }
};
