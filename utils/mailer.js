// const nodemailer = require('nodemailer');

// const port = parseInt(process.env.SMTP_PORT || '587', 10);
// const isSecure = process.env.SMTP_SECURE === 'true' || port === 465;

// // Build High-Performance Pooled SMTP Transporter
// const transporter = nodemailer.createTransport({
//   host: process.env.SMTP_HOST || 'smtp.gmail.com',
//   port,
//   secure: isSecure,
//   requireTLS: !isSecure,
//   pool: true,
//   maxConnections: 5,
//   maxMessages: 100,
//   connectionTimeout: 8000,
//   greetingTimeout: 8000,
//   socketTimeout: 10000,
//   auth: {
//     user: process.env.SMTP_USER,
//     pass: process.env.SMTP_PASS,
//   },
// });

// // Warm up the connection pool in the background on startup (only when not using Resend HTTPS API)
// if (!process.env.RESEND_API_KEY) {
//   transporter.verify().then(() => {
//     console.log('[SMTP Mailer] Persistent Gmail SMTP connection pool initialized and verified successfully');
//   }).catch(err => {
//     console.warn('[SMTP Mailer Warning] Initial connection pool verification deferred:', err.message);
//   });
// }

// async function sendEmail(mailOptions) {
//   const apiKey = process.env.RESEND_API_KEY;
//   if (apiKey) {
//     const from = process.env.RESEND_FROM || 'Amana Direct Aid <onboarding@resend.dev>';
//     const res = await fetch('https://api.resend.com/emails', {
//       method: 'POST',
//       headers: {
//         Authorization: `Bearer ${apiKey}`,
//         'Content-Type': 'application/json',
//       },
//       body: JSON.stringify({
//         from,
//         to: Array.isArray(mailOptions.to) ? mailOptions.to : [mailOptions.to],
//         subject: mailOptions.subject,
//         html: mailOptions.html,
//         text: mailOptions.text,

//       }),
//     });
//     const data = await res.json().catch(() => ({}));
//     if (!res.ok) {
//       throw new Error(data.message || `Resend API error (${res.status})`);
//     }
//     return { messageId: data.id };
//   }
//   return transporter.sendMail(mailOptions);
// }

// /**
//  * Build an authentic branded OTP email payload optimized for 100% inbox placement
//  * @param {Object} options
//  * @param {string} options.to Recipient email address
//  * @param {string} options.otp 6-digit verification code
//  * @param {'signup' | 'forgot-password'} [options.type]
//  * @param {string} [options.name] Recipient name
//  * @param {string} [options.retrievalToken] Single-use token to view and copy code on dedicated page
//  */
// function buildOtpEmailPayload({ to, otp, type = 'signup', name = 'there', retrievalToken }) {
//   const isSignup = type === 'signup';
//   const title = isSignup ? 'Verify Your Email Address' : 'Reset Your Password';
//   const actionDescription = isSignup
//     ? 'Welcome to Amana. To complete your registration, click the button below to safely view and copy your 6-digit security verification code:'
//     : 'We received a request to reset your Amana account password. Click the button below to safely view and copy your 6-digit security verification code:';

//   const rawClientUrl = (process.env.CLIENT_URL || 'http://localhost:8080').trim();

//   // If retrievalToken is provided, link to the dedicated /security-code page
//   const securityCodeUrl = retrievalToken
//     ? `${rawClientUrl}/security-code?token=${encodeURIComponent(retrievalToken)}`
//     : null;

//   // Anti-spam heuristic: when using retrievalToken, subject never contains raw numbers
//   const subject = securityCodeUrl
//     ? (isSignup
//         ? 'Amana Security Verification Request'
//         : 'Amana Password Reset Request')
//     : (isSignup
//         ? `Amana verification code: ${otp}`
//         : `Amana password reset code: ${otp}`);

//   // High-deliverability HTML email template
//   // Light background, high contrast, clean typography, zero spam heuristics (no hidden 0-pixel text, no raw SVG)
//   const htmlContent = `
// <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
// <html xmlns="http://www.w3.org/1999/xhtml" lang="en">
// <head>
//   <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//   <title>${title}</title>
// </head>
// <body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
//   <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 40px 16px;">
//     <tr>
//       <td align="center">
//         <!-- Main Container Card -->
//         <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 520px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
//           <!-- Top Accent Bar -->
//           <tr>
//             <td height="4" style="background-color: #0F172A; font-size: 0; line-height: 0;">&nbsp;</td>
//           </tr>

//           <!-- Header -->
//           <tr>
//             <td style="padding: 32px 32px 20px 32px; border-bottom: 1px solid #F1F5F9;">
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
//                 <tr>
//                   <td>
//                     <div style="font-size: 20px; font-weight: 800; letter-spacing: -0.5px; color: #0F172A;">
//                       Amana
//                     </div>
//                     <div style="font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #64748B; margin-top: 2px;">
//                       Direct Aid · Addis Ababa
//                     </div>
//                   </td>
//                 </tr>
//               </table>
//             </td>
//           </tr>

//           <!-- Body -->
//           <tr>
//             <td style="padding: 28px 32px;">
//               <h1 style="font-size: 18px; font-weight: 700; color: #0F172A; margin: 0 0 12px 0;">
//                 ${title}
//               </h1>
//               <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
//                 Hello${name && name !== 'there' ? ` ${name}` : ''},<br />
//                 ${actionDescription}
//               </p>

//               <!-- Verification Code Retrieval Box -->
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
//                 <tr>
//                   <td align="center" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 28px 20px; text-align: center;">
//                     <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #64748B; margin-bottom: 16px; font-weight: 600;">
//                       Security Verification Code
//                     </div>
                    
//                     ${securityCodeUrl ? `
//                     <!-- Prominent Retrieval Button -->
//                     <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
//                       <tr>
//                         <td align="center" style="background-color: #0F172A; border-radius: 10px;">
//                           <a href="${securityCodeUrl}" target="_blank" style="display: inline-block; background-color: #0F172A; color: #FFFFFF; font-size: 14px; font-weight: 600; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; text-decoration: none; padding: 13px 28px; border-radius: 10px; letter-spacing: 0.02em;">
//                             View Security Code &rarr;
//                           </a>
//                         </td>
//                       </tr>
//                     </table>
//                     <div style="font-size: 11px; color: #64748B; margin-top: 14px; line-height: 1.4;">
//                       Opens a secure page to view and copy your code with 1 click
//                     </div>
//                     ` : `
//                     <!-- 6-Digit OTP fallback with single-click select -->
//                     <div style="font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #0F172A; font-family: 'SF Mono', 'Roboto Mono', Menlo, Monaco, Consolas, monospace; -webkit-user-select: all; -moz-user-select: all; user-select: all; line-height: 1.2; display: inline-block; padding: 4px 8px;">
//                       ${otp}
//                     </div>
//                     `}

//                     <div style="font-size: 11px; color: #D97706; margin-top: 12px; font-weight: 500;">
//                       ⏱ Valid for 10 minutes
//                     </div>
//                   </td>
//                 </tr>
//               </table>

//               <!-- Notice -->
//               <p style="font-size: 12px; line-height: 1.5; color: #64748B; margin: 0;">
//                 If you did not initiate this request, please disregard this email. Your account remains secure as long as you do not share this link.
//               </p>
//             </td>
//           </tr>

//           <!-- Footer -->
//           <tr>
//             <td style="padding: 24px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
//               <p style="font-size: 11px; color: #64748B; margin: 0 0 6px 0; line-height: 1.4;">
//                 © ${new Date().getFullYear()} Amana Direct Aid Network. All rights reserved.<br />
//                 Addis Ababa, Ethiopia
//               </p>
//               <p style="font-size: 10px; color: #94A3B8; margin: 0;">
//                 This is an automated transactional security message sent to ${to}.
//               </p>
//             </td>
//           </tr>

//         </table>
//       </td>
//     </tr>
//   </table>
// </body>
// </html>
//   `;

//   // Clean, high-deliverability plain text version matching the HTML
//   const textContent = securityCodeUrl
//     ? `
// Amana Direct Aid · Addis Ababa
// ===============================================
// ${title}

// Hello${name && name !== 'there' ? ` ${name}` : ''},

// ${actionDescription}

// View and copy your 6-digit security code here:
// ${securityCodeUrl}

// (This link is valid for 10 minutes)

// If you did not request this verification, you can safely ignore this email. Never share your verification link with anyone.

// --
// © ${new Date().getFullYear()} Amana Direct Aid Network
// Addis Ababa, Ethiopia
// This is an automated transactional security message sent to ${to}.
// `.trim()
//     : `
// Amana Direct Aid · Addis Ababa
// ===============================================
// ${title}

// Hello${name && name !== 'there' ? ` ${name}` : ''},

// ${actionDescription}

// YOUR VERIFICATION CODE:
// ${otp}

// (This code is valid for 10 minutes)

// If you did not request this code, you can safely ignore this email. Never share your verification code with anyone.

// --
// © ${new Date().getFullYear()} Amana Direct Aid Network
// Addis Ababa, Ethiopia
// This is an automated transactional security message sent to ${to}.
// `.trim();

//   const payload = {
//     from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
//     to,
//     replyTo: process.env.SMTP_USER,
//     subject,
//     text: textContent,
//     html: htmlContent,
//   };

//   // When self-sending (recipient matches SMTP_USER), Gmail's deduplication automatically
//   // skips the Inbox and archives to Sent/All Mail. Adding BCC ensures Gmail drops it in Inbox.
//   const smtpUser = (process.env.SMTP_USER || '').trim().toLowerCase();
//   if (to && to.trim().toLowerCase() === smtpUser) {
//     payload.bcc = to;
//   }

//   return payload;
// }

// /**
//  * Send an authentic branded OTP email optimized for 100% inbox placement
//  * @param {Object} options
//  * @param {string} options.to Recipient email address
//  * @param {string} options.otp 6-digit verification code
//  * @param {'signup' | 'forgot-password'} [options.type]
//  * @param {string} [options.name] Recipient name
//  */
// async function sendOtpEmail(options) {
//   const payload = buildOtpEmailPayload(options);
//   const info = await sendEmail(payload);
//   return info;
// }

// /**
//  * Send an incoming contact form dispatch to the organization's administration mailbox
//  * @param {Object} options
//  * @param {string} options.name Sender full name
//  * @param {string} options.email Sender email
//  * @param {string} options.phone Sender phone number
//  * @param {string} options.subcity Sub-City / Woreda
//  * @param {string} options.subject Inquiry subject / classification
//  * @param {string} options.message Detailed message / monograph
//  * @param {string} options.referenceCode Official tracking code (e.g. DISP-123456)
//  */
// async function sendContactDispatchEmail({
//   name,
//   email,
//   phone,
//   subcity = 'Kirkos',
//   subject = 'General Inquiry',
//   message,
//   referenceCode,
// }) {
//   const adminRecipient = process.env.CONTACT_EMAIL || process.env.SMTP_USER;
//   const emailSubject = `[Amana Dispatch ${referenceCode}] ${subject} - ${name}`;

//   const htmlContent = `
// <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
// <html xmlns="http://www.w3.org/1999/xhtml" lang="en">
// <head>
//   <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//   <title>${emailSubject}</title>
// </head>
// <body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
//   <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 32px 16px;">
//     <tr>
//       <td align="center">
//         <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
//           <!-- Top Accent Bar -->
//           <tr>
//             <td height="4" style="background-color: #D97706; font-size: 0; line-height: 0;">&nbsp;</td>
//           </tr>

//           <!-- Header -->
//           <tr>
//             <td style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #F1F5F9;">
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
//                 <tr>
//                   <td style="vertical-align: middle;">
//                     <div style="font-size: 17px; font-weight: 800; letter-spacing: -0.4px; color: #0F172A; line-height: 1.25;">
//                       Amana Direct Aid Network
//                     </div>
//                     <div style="font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #64748B; margin-top: 3px; line-height: 1.3;">
//                       Field Headquarters · Direct Dispatch Log
//                     </div>
//                   </td>
//                   <td align="right" nowrap="nowrap" style="white-space: nowrap; vertical-align: middle; padding-left: 12px; width: 1%;">
//                     <span style="display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none; padding: 4px 12px; border-radius: 9999px; background-color: #FEF3C7; color: #92400E; font-size: 11px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; mso-line-height-rule: exactly; line-height: 16px;">
//                       ${referenceCode}
//                     </span>
//                   </td>
//                 </tr>
//               </table>
//             </td>
//           </tr>

//           <!-- Body -->
//           <tr>
//             <td style="padding: 28px 32px;">
//               <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #D97706; font-weight: 700; margin-bottom: 4px;">
//                 Incoming Community Dispatch
//               </div>
//               <h1 style="font-size: 20px; font-weight: 700; color: #0F172A; margin: 0 0 20px 0;">
//                 ${subject}
//               </h1>

//               <!-- Dossier Details Table -->
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; margin-bottom: 24px; font-size: 13px;">
//                 <tr>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 140px; font-weight: 600;">Full Name:</td>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0F172A; font-weight: 600;">${name}</td>
//                 </tr>
//                 <tr>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Email:</td>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0284C7; font-weight: 600;">
//                     <a href="mailto:${email}" style="color: #0284C7; text-decoration: none;">${email}</a>
//                   </td>
//                 </tr>
//                 <tr>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Direct Phone:</td>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0F172A; font-family: monospace;">${phone}</td>
//                 </tr>
//                 <tr>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Sub-City / Woreda:</td>
//                   <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0F172A;">${subcity}</td>
//                 </tr>
//                 <tr>
//                   <td style="padding: 12px 16px; color: #64748B; font-weight: 600;">Classification:</td>
//                   <td style="padding: 12px 16px; color: #0F172A; font-weight: 600;">${subject}</td>
//                 </tr>
//               </table>

//               <!-- Detailed Message Box -->
//               <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748B; font-weight: 700; margin-bottom: 8px;">
//                 Dispatch Monograph / Details:
//               </div>
//               <div style="background-color: #FFFFFF; border: 1px solid #CBD5E1; border-left: 4px solid #0F172A; border-radius: 8px; padding: 18px; font-size: 14px; line-height: 1.6; color: #1E293B; white-space: pre-wrap;">${message}</div>

//               <div style="margin-top: 24px; padding: 14px 16px; background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 8px; font-size: 12px; color: #065F46;">
//                 💡 <strong>Direct Reply Enabled:</strong> You can hit <em>Reply</em> in your email client to send an email directly to <strong>${name}</strong> (${email}).
//               </div>
//             </td>
//           </tr>

//           <!-- Footer -->
//           <tr>
//             <td style="padding: 20px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
//               <p style="font-size: 11px; color: #64748B; margin: 0; line-height: 1.4;">
//                 Amana Direct Aid · ACSO Registration Certificate No. 4182<br />
//                 Kirkos Sub-City, Woreda 03, Addis Ababa, Ethiopia
//               </p>
//             </td>
//           </tr>

//         </table>
//       </td>
//     </tr>
//   </table>
// </body>
// </html>
//   `;

//   const textContent = `
// Amana Direct Aid Network - Direct Dispatch Log
// Reference: ${referenceCode}
// Classification: ${subject}
// ==================================================

// SENDER INFORMATION:
// - Name: ${name}
// - Email: ${email}
// - Phone: ${phone}
// - Sub-City / Woreda: ${subcity}

// MESSAGE DETAILS:
// ${message}

// --------------------------------------------------
// Reply directly to this email to respond to ${name} (${email}).
// Amana Direct Aid Network · Addis Ababa, Ethiopia
//   `.trim();

//   const info = await sendEmail({
//     from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
//     to: adminRecipient,
//     replyTo: email,
//     subject: emailSubject,
//     text: textContent,
//     html: htmlContent,
//   });

//   return info;
// }

// /**
//  * Send an automated confirmation letter to the visitor acknowledging their dispatch
//  * @param {Object} options
//  * @param {string} options.to Recipient visitor email
//  * @param {string} options.name Visitor name
//  * @param {string} options.referenceCode Tracking code
//  * @param {string} options.subject Inquiry classification
//  */
// async function sendContactAutoReplyEmail({
//   to,
//   name,
//   referenceCode,
//   subject = 'Inquiry',
// }) {
//   const emailSubject = `Dispatch Received [${referenceCode}] - Amana Direct Aid`;

//   const htmlContent = `
// <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
// <html xmlns="http://www.w3.org/1999/xhtml" lang="en">
// <head>
//   <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//   <title>${emailSubject}</title>
// </head>
// <body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
//   <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 32px 16px;">
//     <tr>
//       <td align="center">
//         <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 540px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
//           <!-- Top Accent Bar -->
//           <tr>
//             <td height="4" style="background-color: #10B981; font-size: 0; line-height: 0;">&nbsp;</td>
//           </tr>

//           <!-- Header -->
//           <tr>
//             <td style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #F1F5F9;">
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
//                 <tr>
//                   <td style="vertical-align: middle;">
//                     <div style="font-size: 17px; font-weight: 800; letter-spacing: -0.4px; color: #0F172A; line-height: 1.25;">
//                       Amana Direct Aid
//                     </div>
//                     <div style="font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #64748B; margin-top: 3px; line-height: 1.3;">
//                       Direct Dispatch Confirmation
//                     </div>
//                   </td>
//                   <td align="right" nowrap="nowrap" style="white-space: nowrap; vertical-align: middle; padding-left: 12px; width: 1%;">
//                     <span style="display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none; padding: 4px 12px; border-radius: 9999px; background-color: #D1FAE5; color: #065F46; font-size: 11px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; mso-line-height-rule: exactly; line-height: 16px;">
//                       ${referenceCode}
//                     </span>
//                   </td>
//                 </tr>
//               </table>
//             </td>
//           </tr>

//           <!-- Body -->
//           <tr>
//             <td style="padding: 28px 32px;">
//               <h1 style="font-size: 18px; font-weight: 700; color: #0F172A; margin: 0 0 12px 0;">
//                 Dispatch Logged Successfully
//               </h1>
//               <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px 0;">
//                 Hello <strong>${name}</strong>,<br /><br />
//                 Thank you for contacting Amana Direct Aid Network. Your report regarding <strong>${subject}</strong> has been registered into our field coordination queue under reference tracking code:
//               </p>

//               <!-- Reference Badge Card -->
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
//                 <tr>
//                   <td align="center" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px 16px;">
//                     <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.15em; color: #64748B; margin-bottom: 6px; font-weight: 600;">
//                       Dispatch Tracking Code
//                     </div>
//                     <div style="font-size: 26px; font-weight: 800; letter-spacing: 2px; color: #0F172A; font-family: monospace; white-space: nowrap; word-break: keep-all; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none;">
//                       ${referenceCode}
//                     </div>
//                     <div style="font-size: 12px; color: #059669; margin-top: 6px; font-weight: 500;">
//                       ✓ Logged in Active Intake Registry
//                     </div>
//                   </td>
//                 </tr>
//               </table>

//               <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
//                 An on-site field coordinator or casework officer in Addis Ababa will review your dispatch details and respond directly within <strong>4 business hours</strong>.
//               </p>

//               <div style="padding: 14px 16px; background-color: #FEF3C7; border: 1px solid #FDE68A; border-radius: 8px; font-size: 12px; color: #92400E; line-height: 1.5;">
//                 ⚠️ <strong>Urgent Life-Safety Notice:</strong> If referring an acute emergency requiring immediate shelter or emergency pediatric medical nourishment, please bypass email and call our 24/7 Field Hotline at <strong>+251 911 234 567</strong>.
//               </div>
//             </td>
//           </tr>

//           <!-- Footer -->
//           <tr>
//             <td style="padding: 20px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
//               <p style="font-size: 11px; color: #64748B; margin: 0 0 4px 0; line-height: 1.4;">
//                 © ${new Date().getFullYear()} Amana Direct Aid Network. All rights reserved.<br />
//                 Kirkos Sub-City, Woreda 03, Addis Ababa, Ethiopia
//               </p>
//               <p style="font-size: 10px; color: #94A3B8; margin: 0;">
//                 This is an automated notification confirming receipt of your message.
//               </p>
//             </td>
//           </tr>

//         </table>
//       </td>
//     </tr>
//   </table>
// </body>
// </html>
//   `;

//   const textContent = `
// Amana Direct Aid Network - Dispatch Confirmation
// Reference: ${referenceCode}
// ==================================================

// Hello ${name},

// Thank you for reaching out to Amana Direct Aid Network.
// Your inquiry regarding "${subject}" has been successfully logged under tracking reference: ${referenceCode}.

// A field officer or verification coordinator will review your dispatch and get in touch within 4 business hours.

// If this is an acute life-safety emergency, please bypass email and call our 24/7 Emergency Hotline directly at: +251 911 234 567.

// Amana Direct Aid Network
// Kirkos Sub-City, Addis Ababa, Ethiopia
//   `.trim();

//   const info = await sendEmail({
//     from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
//     to,
//     replyTo: process.env.CONTACT_EMAIL || process.env.SMTP_USER,
//     subject: emailSubject,
//     text: textContent,
//     html: htmlContent,
//     headers: {
//       'Auto-Submitted': 'auto-generated',
//       'X-Auto-Response-Suppress': 'All',
//     },
//   });

//   return info;
// }

// /**
//  * Send an official thank-you appreciation email to a ranked contributor
//  * @param {Object} options
//  * @param {string} options.to Donor email address
//  * @param {string} options.name Donor name
//  * @param {number} options.totalDonated Total lifetime/active donation amount
//  * @param {number} options.donationCount Number of recorded gifts
//  * @param {string} options.tier Giving tier (e.g. Diamond, Gold, Silver, Bronze, Member)
//  */
// async function sendDonorThankYouEmail({
//   to,
//   name,
//   totalDonated = 0,
//   donationCount = 0,
//   tier = 'Valued Partner',
// }) {
//   const emailSubject = `With heartfelt gratitude from Amana Direct Aid Network, ${name}`;
//   const formattedAmount = `ETB ${Number(totalDonated).toLocaleString('en-US')}`;

//   const htmlContent = `
// <!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
// <html xmlns="http://www.w3.org/1999/xhtml" lang="en">
// <head>
//   <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
//   <meta name="viewport" content="width=device-width, initial-scale=1.0" />
//   <title>${emailSubject}</title>
// </head>
// <body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
//   <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 32px 16px;">
//     <tr>
//       <td align="center">
//         <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 580px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
//           <!-- Top Accent Bar -->
//           <tr>
//             <td height="4" style="background-color: #059669; font-size: 0; line-height: 0;">&nbsp;</td>
//           </tr>

//           <!-- Header -->
//           <tr>
//             <td style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #F1F5F9;">
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
//                 <tr>
//                   <td style="vertical-align: middle;">
//                     <div style="font-size: 17px; font-weight: 800; letter-spacing: -0.4px; color: #0F172A; line-height: 1.25;">
//                       Amana Direct Aid Network
//                     </div>
//                     <div style="font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #64748B; margin-top: 3px; line-height: 1.3;">
//                       Donor Relations · Direct Aid Recognition
//                     </div>
//                   </td>
//                   <td align="right" nowrap="nowrap" style="white-space: nowrap; vertical-align: middle; padding-left: 12px; width: 1%;">
//                     <span style="display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none; padding: 4px 12px; border-radius: 9999px; background-color: #D1FAE5; color: #065F46; font-size: 11px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; mso-line-height-rule: exactly; line-height: 16px;">
//                       ${tier} Tier
//                     </span>
//                   </td>
//                 </tr>
//               </table>
//             </td>
//           </tr>

//           <!-- Body -->
//           <tr>
//             <td style="padding: 28px 32px;">
//               <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; color: #059669; font-weight: 700; margin-bottom: 6px;">
//                 Community Impact Gratitude
//               </div>
//               <h1 style="font-size: 20px; font-weight: 700; color: #0F172A; margin: 0 0 16px 0; line-height: 1.3;">
//                 Thank You for Your Generosity, ${name}
//               </h1>

//               <p style="font-size: 14px; line-height: 1.65; color: #334155; margin: 0 0 20px 0;">
//                 Dear <strong>${name}</strong>,<br /><br />
//                 On behalf of the vulnerable households, elders, and families supported across Addis Ababa, our field coordination team extends our deepest gratitude for your continued partnership with Amana Direct Aid Network.
//               </p>

//               <!-- Giving Stats Card -->
//               <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; margin-bottom: 24px; font-size: 13px;">
//                 <tr>
//                   <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 160px; font-weight: 600;">Contributor Rank & Tier:</td>
//                   <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #0F172A; font-weight: 700;">
//                     <span style="display: inline-block; white-space: nowrap; word-break: keep-all; padding: 2px 8px; border-radius: 6px; background-color: #ECFDF5; color: #047857; font-size: 12px;">
//                       ${tier}
//                     </span>
//                   </td>
//                 </tr>
//                 <tr>
//                   <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Total Active Contribution:</td>
//                   <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #059669; font-weight: 800; font-family: monospace; font-size: 14px;">
//                     ${formattedAmount}
//                   </td>
//                 </tr>
//                 <tr>
//                   <td style="padding: 12px 18px; color: #64748B; font-weight: 600;">Recorded Gifts:</td>
//                   <td style="padding: 12px 18px; color: #0F172A; font-weight: 600;">
//                     ${donationCount} ${donationCount === 1 ? 'gift' : 'gifts'}
//                   </td>
//                 </tr>
//               </table>

//               <!-- Community Impact Monograph -->
//               <div style="background-color: #F0FDF4; border-left: 4px solid #10B981; border-radius: 8px; padding: 16px 18px; margin-bottom: 22px; font-size: 13.5px; line-height: 1.6; color: #166534;">
//                 <strong>Direct Delivery in Action:</strong> Your contributions directly fund verified doorstep food packages, essential pediatric nutrition, and emergency medical aid to vulnerable families in Kirkos, Gulele, Kolfe Keranio, and neighboring woredas.
//               </div>

//               <p style="font-size: 13.5px; line-height: 1.65; color: #475569; margin: 0 0 24px 0;">
//                 Because of your support, aid is delivered with 100% mutual-aid transparency, documented directly to verified beneficiaries with zero intermediate leakage.
//               </p>

//               <div style="font-size: 13.5px; line-height: 1.5; color: #334155;">
//                 With sincere appreciation,<br />
//                 <strong>The Amana Direct Aid Network Team</strong><br />
//                 <span style="font-size: 12px; color: #64748B;">Kirkos Sub-City, Addis Ababa, Ethiopia</span>
//               </div>
//             </td>
//           </tr>

//           <!-- Footer -->
//           <tr>
//             <td style="padding: 20px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
//               <p style="font-size: 11px; color: #64748B; margin: 0 0 4px 0; line-height: 1.4;">
//                 © ${new Date().getFullYear()} Amana Direct Aid Network. ACSO Registration Certificate No. 4182<br />
//                 Federal Democratic Republic of Ethiopia Statutory Humanitarian Operator
//               </p>
//               <p style="font-size: 10px; color: #94A3B8; margin: 0;">
//                 Sent directly by field operations to recognized contributors.
//               </p>
//             </td>
//           </tr>

//         </table>
//       </td>
//     </tr>
//   </table>
// </body>
// </html>
//   `;

//   const textContent = `
// Amana Direct Aid Network · Addis Ababa
// ==================================================
// Donor Appreciation & Impact Recognition

// Dear ${name},

// On behalf of the vulnerable households and families supported across Addis Ababa, our field coordination team extends our deepest gratitude for your continued partnership with Amana Direct Aid Network.

// CONTRIBUTION HIGHLIGHTS:
// - Contributor Tier: ${tier}
// - Total Active Contribution: ${formattedAmount}
// - Recorded Gifts: ${donationCount}

// Your support directly funds verified doorstep food baskets, acute malnutrition supplies, and emergency healthcare relief to families in need with full transparency and zero intermediate leakage.

// Thank you for your generosity and trust.

// Warm regards,
// The Amana Direct Aid Network Team
// Kirkos Sub-City, Addis Ababa, Ethiopia
// ACSO Registration Certificate No. 4182
//   `.trim();

//   const info = await sendEmail({
//     from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
//     to,
//     replyTo: process.env.CONTACT_EMAIL || process.env.SMTP_USER,
//     subject: emailSubject,
//     text: textContent,
//     html: htmlContent,
//     headers: {
//       'Auto-Submitted': 'auto-generated',
//       'X-Auto-Response-Suppress': 'All',
//     },
//   });

//   return info;
// }

// module.exports = {
//   transporter,
//   sendOtpEmail,
//   buildOtpEmailPayload,
//   sendContactDispatchEmail,
//   sendContactAutoReplyEmail,
//   sendDonorThankYouEmail,
// };

const nodemailer = require('nodemailer');

const port = parseInt(process.env.SMTP_PORT || '587', 10);
const isSecure = process.env.SMTP_SECURE === 'true' || port === 465;

// Build High-Performance Pooled SMTP Transporter
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port,
  secure: isSecure,
  requireTLS: !isSecure,
  pool: true,
  maxConnections: 5,
  maxMessages: 100,
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 10000,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

// Warm up the connection pool in the background on startup (only when not using an HTTPS email API)
if (!process.env.BREVO_API_KEY && !process.env.RESEND_API_KEY) {
  transporter.verify().then(() => {
    console.log('[SMTP Mailer] Persistent Gmail SMTP connection pool initialized and verified successfully');
  }).catch(err => {
    console.warn('[SMTP Mailer Warning] Initial connection pool verification deferred:', err.message);
  });
}

async function sendEmail(mailOptions) {
  const recipients = Array.isArray(mailOptions.to) ? mailOptions.to : [mailOptions.to];

  // 1) Brevo HTTPS API (port 443 - works on hosts that block SMTP ports)
  const brevoKey = process.env.BREVO_API_KEY;
  if (brevoKey) {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({
        sender: {
          name: 'Amana Direct Aid',
          email: process.env.BREVO_SENDER_EMAIL || process.env.SMTP_USER,
        },
        to: recipients.map((email) => ({ email })),
        subject: mailOptions.subject,
        htmlContent: mailOptions.html,
        textContent: mailOptions.text,
        ...(mailOptions.replyTo && { replyTo: { email: mailOptions.replyTo } }),
        ...(mailOptions.headers && { headers: mailOptions.headers }),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Brevo API error (${res.status})`);
    }
    return { messageId: data.messageId };
  }

  // 2) Resend HTTPS API (requires a verified domain to send to anyone but your own account email)
  const apiKey = process.env.RESEND_API_KEY;
  if (apiKey) {
    const from = process.env.RESEND_FROM || 'Amana Direct Aid <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: recipients,
        subject: mailOptions.subject,
        html: mailOptions.html,
        text: mailOptions.text,
        ...(mailOptions.replyTo && { reply_to: mailOptions.replyTo }),
        ...(mailOptions.headers && { headers: mailOptions.headers }),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.message || `Resend API error (${res.status})`);
    }
    return { messageId: data.id };
  }

  // 3) Plain SMTP via nodemailer (blocked on Render free tier)
  return transporter.sendMail(mailOptions);
}

/**
 * Build an authentic branded OTP email payload optimized for 100% inbox placement
 * @param {Object} options
 * @param {string} options.to Recipient email address
 * @param {string} options.otp 6-digit verification code
 * @param {'signup' | 'forgot-password'} [options.type]
 * @param {string} [options.name] Recipient name
 * @param {string} [options.retrievalToken] Single-use token to view and copy code on dedicated page
 */
function buildOtpEmailPayload({ to, otp, type = 'signup', name = 'there', retrievalToken }) {
  const isSignup = type === 'signup';
  const title = isSignup ? 'Verify Your Email Address' : 'Reset Your Password';
  const actionDescription = isSignup
    ? 'Welcome to Amana. To complete your registration, click the button below to safely view and copy your 6-digit security verification code:'
    : 'We received a request to reset your Amana account password. Click the button below to safely view and copy your 6-digit security verification code:';

  const rawClientUrl = (process.env.CLIENT_URL || 'http://localhost:8080').trim();

  // If retrievalToken is provided, link to the dedicated /security-code page
  const securityCodeUrl = retrievalToken
    ? `${rawClientUrl}/security-code?token=${encodeURIComponent(retrievalToken)}`
    : null;

  // Anti-spam heuristic: when using retrievalToken, subject never contains raw numbers
  const subject = securityCodeUrl
    ? (isSignup
        ? 'Amana Security Verification Request'
        : 'Amana Password Reset Request')
    : (isSignup
        ? `Amana verification code: ${otp}`
        : `Amana password reset code: ${otp}`);

  // High-deliverability HTML email template
  // Light background, high contrast, clean typography, zero spam heuristics (no hidden 0-pixel text, no raw SVG)
  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 40px 16px;">
    <tr>
      <td align="center">
        <!-- Main Container Card -->
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 520px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -2px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
          <!-- Top Accent Bar -->
          <tr>
            <td height="4" style="background-color: #0F172A; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 32px 32px 20px 32px; border-bottom: 1px solid #F1F5F9;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td>
                    <div style="font-size: 20px; font-weight: 800; letter-spacing: -0.5px; color: #0F172A;">
                      Amana
                    </div>
                    <div style="font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: #64748B; margin-top: 2px;">
                      Direct Aid · Addis Ababa
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 28px 32px;">
              <h1 style="font-size: 18px; font-weight: 700; color: #0F172A; margin: 0 0 12px 0;">
                ${title}
              </h1>
              <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 24px 0;">
                Hello${name && name !== 'there' ? ` ${name}` : ''},<br />
                ${actionDescription}
              </p>

              <!-- Verification Code Retrieval Box -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
                <tr>
                  <td align="center" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 14px; padding: 28px 20px; text-align: center;">
                    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.14em; color: #64748B; margin-bottom: 16px; font-weight: 600;">
                      Security Verification Code
                    </div>
                    
                    ${securityCodeUrl ? `
                    <!-- Prominent Retrieval Button -->
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0" align="center" style="margin: 0 auto;">
                      <tr>
                        <td align="center" style="background-color: #0F172A; border-radius: 10px;">
                          <a href="${securityCodeUrl}" target="_blank" style="display: inline-block; background-color: #0F172A; color: #FFFFFF; font-size: 14px; font-weight: 600; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; text-decoration: none; padding: 13px 28px; border-radius: 10px; letter-spacing: 0.02em;">
                            View Security Code &rarr;
                          </a>
                        </td>
                      </tr>
                    </table>
                    <div style="font-size: 11px; color: #64748B; margin-top: 14px; line-height: 1.4;">
                      Opens a secure page to view and copy your code with 1 click
                    </div>
                    ` : `
                    <!-- 6-Digit OTP fallback with single-click select -->
                    <div style="font-size: 34px; font-weight: 800; letter-spacing: 10px; color: #0F172A; font-family: 'SF Mono', 'Roboto Mono', Menlo, Monaco, Consolas, monospace; -webkit-user-select: all; -moz-user-select: all; user-select: all; line-height: 1.2; display: inline-block; padding: 4px 8px;">
                      ${otp}
                    </div>
                    `}

                    <div style="font-size: 11px; color: #D97706; margin-top: 12px; font-weight: 500;">
                      ⏱ Valid for 10 minutes
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Notice -->
              <p style="font-size: 12px; line-height: 1.5; color: #64748B; margin: 0;">
                If you did not initiate this request, please disregard this email. Your account remains secure as long as you do not share this link.
              </p>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 24px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
              <p style="font-size: 11px; color: #64748B; margin: 0 0 6px 0; line-height: 1.4;">
                © ${new Date().getFullYear()} Amana Direct Aid Network. All rights reserved.<br />
                Addis Ababa, Ethiopia
              </p>
              <p style="font-size: 10px; color: #94A3B8; margin: 0;">
                This is an automated transactional security message sent to ${to}.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  // Clean, high-deliverability plain text version matching the HTML
  const textContent = securityCodeUrl
    ? `
Amana Direct Aid · Addis Ababa
===============================================
${title}

Hello${name && name !== 'there' ? ` ${name}` : ''},

${actionDescription}

View and copy your 6-digit security code here:
${securityCodeUrl}

(This link is valid for 10 minutes)

If you did not request this verification, you can safely ignore this email. Never share your verification link with anyone.

--
© ${new Date().getFullYear()} Amana Direct Aid Network
Addis Ababa, Ethiopia
This is an automated transactional security message sent to ${to}.
`.trim()
    : `
Amana Direct Aid · Addis Ababa
===============================================
${title}

Hello${name && name !== 'there' ? ` ${name}` : ''},

${actionDescription}

YOUR VERIFICATION CODE:
${otp}

(This code is valid for 10 minutes)

If you did not request this code, you can safely ignore this email. Never share your verification code with anyone.

--
© ${new Date().getFullYear()} Amana Direct Aid Network
Addis Ababa, Ethiopia
This is an automated transactional security message sent to ${to}.
`.trim();

  const payload = {
    from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
    to,
    replyTo: process.env.SMTP_USER,
    subject,
    text: textContent,
    html: htmlContent,
  };

  // When self-sending (recipient matches SMTP_USER), Gmail's deduplication automatically
  // skips the Inbox and archives to Sent/All Mail. Adding BCC ensures Gmail drops it in Inbox.
  const smtpUser = (process.env.SMTP_USER || '').trim().toLowerCase();
  if (to && to.trim().toLowerCase() === smtpUser) {
    payload.bcc = to;
  }

  return payload;
}

/**
 * Send an authentic branded OTP email optimized for 100% inbox placement
 * @param {Object} options
 * @param {string} options.to Recipient email address
 * @param {string} options.otp 6-digit verification code
 * @param {'signup' | 'forgot-password'} [options.type]
 * @param {string} [options.name] Recipient name
 */
async function sendOtpEmail(options) {
  const payload = buildOtpEmailPayload(options);
  const info = await sendEmail(payload);
  return info;
}

/**
 * Send an incoming contact form dispatch to the organization's administration mailbox
 * @param {Object} options
 * @param {string} options.name Sender full name
 * @param {string} options.email Sender email
 * @param {string} options.phone Sender phone number
 * @param {string} options.subcity Sub-City / Woreda
 * @param {string} options.subject Inquiry subject / classification
 * @param {string} options.message Detailed message / monograph
 * @param {string} options.referenceCode Official tracking code (e.g. DISP-123456)
 */
async function sendContactDispatchEmail({
  name,
  email,
  phone,
  subcity = 'Kirkos',
  subject = 'General Inquiry',
  message,
  referenceCode,
}) {
  const adminRecipient = process.env.CONTACT_EMAIL || process.env.SMTP_USER;
  const emailSubject = `[Amana Dispatch ${referenceCode}] ${subject} - ${name}`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${emailSubject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 600px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
          <!-- Top Accent Bar -->
          <tr>
            <td height="4" style="background-color: #D97706; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #F1F5F9;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <div style="font-size: 17px; font-weight: 800; letter-spacing: -0.4px; color: #0F172A; line-height: 1.25;">
                      Amana Direct Aid Network
                    </div>
                    <div style="font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #64748B; margin-top: 3px; line-height: 1.3;">
                      Field Headquarters · Direct Dispatch Log
                    </div>
                  </td>
                  <td align="right" nowrap="nowrap" style="white-space: nowrap; vertical-align: middle; padding-left: 12px; width: 1%;">
                    <span style="display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none; padding: 4px 12px; border-radius: 9999px; background-color: #FEF3C7; color: #92400E; font-size: 11px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; mso-line-height-rule: exactly; line-height: 16px;">
                      ${referenceCode}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 28px 32px;">
              <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #D97706; font-weight: 700; margin-bottom: 4px;">
                Incoming Community Dispatch
              </div>
              <h1 style="font-size: 20px; font-weight: 700; color: #0F172A; margin: 0 0 20px 0;">
                ${subject}
              </h1>

              <!-- Dossier Details Table -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; margin-bottom: 24px; font-size: 13px;">
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 140px; font-weight: 600;">Full Name:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0F172A; font-weight: 600;">${name}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Email:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0284C7; font-weight: 600;">
                    <a href="mailto:${email}" style="color: #0284C7; text-decoration: none;">${email}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Direct Phone:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0F172A; font-family: monospace;">${phone}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Sub-City / Woreda:</td>
                  <td style="padding: 12px 16px; border-bottom: 1px solid #E2E8F0; color: #0F172A;">${subcity}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 16px; color: #64748B; font-weight: 600;">Classification:</td>
                  <td style="padding: 12px 16px; color: #0F172A; font-weight: 600;">${subject}</td>
                </tr>
              </table>

              <!-- Detailed Message Box -->
              <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.1em; color: #64748B; font-weight: 700; margin-bottom: 8px;">
                Dispatch Monograph / Details:
              </div>
              <div style="background-color: #FFFFFF; border: 1px solid #CBD5E1; border-left: 4px solid #0F172A; border-radius: 8px; padding: 18px; font-size: 14px; line-height: 1.6; color: #1E293B; white-space: pre-wrap;">${message}</div>

              <div style="margin-top: 24px; padding: 14px 16px; background-color: #ECFDF5; border: 1px solid #A7F3D0; border-radius: 8px; font-size: 12px; color: #065F46;">
                💡 <strong>Direct Reply Enabled:</strong> You can hit <em>Reply</em> in your email client to send an email directly to <strong>${name}</strong> (${email}).
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
              <p style="font-size: 11px; color: #64748B; margin: 0; line-height: 1.4;">
                Amana Direct Aid · ACSO Registration Certificate No. 4182<br />
                Kirkos Sub-City, Woreda 03, Addis Ababa, Ethiopia
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const textContent = `
Amana Direct Aid Network - Direct Dispatch Log
Reference: ${referenceCode}
Classification: ${subject}
==================================================

SENDER INFORMATION:
- Name: ${name}
- Email: ${email}
- Phone: ${phone}
- Sub-City / Woreda: ${subcity}

MESSAGE DETAILS:
${message}

--------------------------------------------------
Reply directly to this email to respond to ${name} (${email}).
Amana Direct Aid Network · Addis Ababa, Ethiopia
  `.trim();

  const info = await sendEmail({
    from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
    to: adminRecipient,
    replyTo: email,
    subject: emailSubject,
    text: textContent,
    html: htmlContent,
  });

  return info;
}

/**
 * Send an automated confirmation letter to the visitor acknowledging their dispatch
 * @param {Object} options
 * @param {string} options.to Recipient visitor email
 * @param {string} options.name Visitor name
 * @param {string} options.referenceCode Tracking code
 * @param {string} options.subject Inquiry classification
 */
async function sendContactAutoReplyEmail({
  to,
  name,
  referenceCode,
  subject = 'Inquiry',
}) {
  const emailSubject = `Dispatch Received [${referenceCode}] - Amana Direct Aid`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${emailSubject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 540px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
          <!-- Top Accent Bar -->
          <tr>
            <td height="4" style="background-color: #10B981; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #F1F5F9;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <div style="font-size: 17px; font-weight: 800; letter-spacing: -0.4px; color: #0F172A; line-height: 1.25;">
                      Amana Direct Aid
                    </div>
                    <div style="font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #64748B; margin-top: 3px; line-height: 1.3;">
                      Direct Dispatch Confirmation
                    </div>
                  </td>
                  <td align="right" nowrap="nowrap" style="white-space: nowrap; vertical-align: middle; padding-left: 12px; width: 1%;">
                    <span style="display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none; padding: 4px 12px; border-radius: 9999px; background-color: #D1FAE5; color: #065F46; font-size: 11px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; mso-line-height-rule: exactly; line-height: 16px;">
                      ${referenceCode}
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 28px 32px;">
              <h1 style="font-size: 18px; font-weight: 700; color: #0F172A; margin: 0 0 12px 0;">
                Dispatch Logged Successfully
              </h1>
              <p style="font-size: 14px; line-height: 1.6; color: #334155; margin: 0 0 20px 0;">
                Hello <strong>${name}</strong>,<br /><br />
                Thank you for contacting Amana Direct Aid Network. Your report regarding <strong>${subject}</strong> has been registered into our field coordination queue under reference tracking code:
              </p>

              <!-- Reference Badge Card -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="margin-bottom: 24px;">
                <tr>
                  <td align="center" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; padding: 20px 16px;">
                    <div style="font-size: 11px; text-transform: uppercase; letter-spacing: 0.15em; color: #64748B; margin-bottom: 6px; font-weight: 600;">
                      Dispatch Tracking Code
                    </div>
                    <div style="font-size: 26px; font-weight: 800; letter-spacing: 2px; color: #0F172A; font-family: monospace; white-space: nowrap; word-break: keep-all; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none;">
                      ${referenceCode}
                    </div>
                    <div style="font-size: 12px; color: #059669; margin-top: 6px; font-weight: 500;">
                      ✓ Logged in Active Intake Registry
                    </div>
                  </td>
                </tr>
              </table>

              <p style="font-size: 13px; line-height: 1.6; color: #475569; margin: 0 0 20px 0;">
                An on-site field coordinator or casework officer in Addis Ababa will review your dispatch details and respond directly within <strong>4 business hours</strong>.
              </p>

              <div style="padding: 14px 16px; background-color: #FEF3C7; border: 1px solid #FDE68A; border-radius: 8px; font-size: 12px; color: #92400E; line-height: 1.5;">
                ⚠️ <strong>Urgent Life-Safety Notice:</strong> If referring an acute emergency requiring immediate shelter or emergency pediatric medical nourishment, please bypass email and call our 24/7 Field Hotline at <strong>+251 911 234 567</strong>.
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
              <p style="font-size: 11px; color: #64748B; margin: 0 0 4px 0; line-height: 1.4;">
                © ${new Date().getFullYear()} Amana Direct Aid Network. All rights reserved.<br />
                Kirkos Sub-City, Woreda 03, Addis Ababa, Ethiopia
              </p>
              <p style="font-size: 10px; color: #94A3B8; margin: 0;">
                This is an automated notification confirming receipt of your message.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const textContent = `
Amana Direct Aid Network - Dispatch Confirmation
Reference: ${referenceCode}
==================================================

Hello ${name},

Thank you for reaching out to Amana Direct Aid Network.
Your inquiry regarding "${subject}" has been successfully logged under tracking reference: ${referenceCode}.

A field officer or verification coordinator will review your dispatch and get in touch within 4 business hours.

If this is an acute life-safety emergency, please bypass email and call our 24/7 Emergency Hotline directly at: +251 911 234 567.

Amana Direct Aid Network
Kirkos Sub-City, Addis Ababa, Ethiopia
  `.trim();

  const info = await sendEmail({
    from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
    to,
    replyTo: process.env.CONTACT_EMAIL || process.env.SMTP_USER,
    subject: emailSubject,
    text: textContent,
    html: htmlContent,
    headers: {
      'Auto-Submitted': 'auto-generated',
      'X-Auto-Response-Suppress': 'All',
    },
  });

  return info;
}

/**
 * Send an official thank-you appreciation email to a ranked contributor
 * @param {Object} options
 * @param {string} options.to Donor email address
 * @param {string} options.name Donor name
 * @param {number} options.totalDonated Total lifetime/active donation amount
 * @param {number} options.donationCount Number of recorded gifts
 * @param {string} options.tier Giving tier (e.g. Diamond, Gold, Silver, Bronze, Member)
 */
async function sendDonorThankYouEmail({
  to,
  name,
  totalDonated = 0,
  donationCount = 0,
  tier = 'Valued Partner',
}) {
  const emailSubject = `With heartfelt gratitude from Amana Direct Aid Network, ${name}`;
  const formattedAmount = `ETB ${Number(totalDonated).toLocaleString('en-US')}`;

  const htmlContent = `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${emailSubject}</title>
</head>
<body style="margin: 0; padding: 0; background-color: #F8FAFC; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0F172A; -webkit-font-smoothing: antialiased;">
  <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; padding: 32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="max-width: 580px; background-color: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05); overflow: hidden;">
          
          <!-- Top Accent Bar -->
          <tr>
            <td height="4" style="background-color: #059669; font-size: 0; line-height: 0;">&nbsp;</td>
          </tr>

          <!-- Header -->
          <tr>
            <td style="padding: 20px 24px 16px 24px; border-bottom: 1px solid #F1F5F9;">
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="vertical-align: middle;">
                    <div style="font-size: 17px; font-weight: 800; letter-spacing: -0.4px; color: #0F172A; line-height: 1.25;">
                      Amana Direct Aid Network
                    </div>
                    <div style="font-size: 10.5px; letter-spacing: 0.1em; text-transform: uppercase; color: #64748B; margin-top: 3px; line-height: 1.3;">
                      Donor Relations · Direct Aid Recognition
                    </div>
                  </td>
                  <td align="right" nowrap="nowrap" style="white-space: nowrap; vertical-align: middle; padding-left: 12px; width: 1%;">
                    <span style="display: inline-block; white-space: nowrap; word-break: keep-all; overflow-wrap: normal; hyphens: none; -webkit-hyphens: none; -ms-hyphens: none; padding: 4px 12px; border-radius: 9999px; background-color: #D1FAE5; color: #065F46; font-size: 11px; font-weight: 700; font-family: monospace; letter-spacing: 0.5px; mso-line-height-rule: exactly; line-height: 16px;">
                      ${tier} Tier
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="padding: 28px 32px;">
              <div style="font-size: 12px; text-transform: uppercase; letter-spacing: 0.12em; color: #059669; font-weight: 700; margin-bottom: 6px;">
                Community Impact Gratitude
              </div>
              <h1 style="font-size: 20px; font-weight: 700; color: #0F172A; margin: 0 0 16px 0; line-height: 1.3;">
                Thank You for Your Generosity, ${name}
              </h1>

              <p style="font-size: 14px; line-height: 1.65; color: #334155; margin: 0 0 20px 0;">
                Dear <strong>${name}</strong>,<br /><br />
                On behalf of the vulnerable households, elders, and families supported across Addis Ababa, our field coordination team extends our deepest gratitude for your continued partnership with Amana Direct Aid Network.
              </p>

              <!-- Giving Stats Card -->
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%" style="background-color: #F8FAFC; border: 1px solid #E2E8F0; border-radius: 12px; margin-bottom: 24px; font-size: 13px;">
                <tr>
                  <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #64748B; width: 160px; font-weight: 600;">Contributor Rank & Tier:</td>
                  <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #0F172A; font-weight: 700;">
                    <span style="display: inline-block; white-space: nowrap; word-break: keep-all; padding: 2px 8px; border-radius: 6px; background-color: #ECFDF5; color: #047857; font-size: 12px;">
                      ${tier}
                    </span>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #64748B; font-weight: 600;">Total Active Contribution:</td>
                  <td style="padding: 12px 18px; border-bottom: 1px solid #E2E8F0; color: #059669; font-weight: 800; font-family: monospace; font-size: 14px;">
                    ${formattedAmount}
                  </td>
                </tr>
                <tr>
                  <td style="padding: 12px 18px; color: #64748B; font-weight: 600;">Recorded Gifts:</td>
                  <td style="padding: 12px 18px; color: #0F172A; font-weight: 600;">
                    ${donationCount} ${donationCount === 1 ? 'gift' : 'gifts'}
                  </td>
                </tr>
              </table>

              <!-- Community Impact Monograph -->
              <div style="background-color: #F0FDF4; border-left: 4px solid #10B981; border-radius: 8px; padding: 16px 18px; margin-bottom: 22px; font-size: 13.5px; line-height: 1.6; color: #166534;">
                <strong>Direct Delivery in Action:</strong> Your contributions directly fund verified doorstep food packages, essential pediatric nutrition, and emergency medical aid to vulnerable families in Kirkos, Gulele, Kolfe Keranio, and neighboring woredas.
              </div>

              <p style="font-size: 13.5px; line-height: 1.65; color: #475569; margin: 0 0 24px 0;">
                Because of your support, aid is delivered with 100% mutual-aid transparency, documented directly to verified beneficiaries with zero intermediate leakage.
              </p>

              <div style="font-size: 13.5px; line-height: 1.5; color: #334155;">
                With sincere appreciation,<br />
                <strong>The Amana Direct Aid Network Team</strong><br />
                <span style="font-size: 12px; color: #64748B;">Kirkos Sub-City, Addis Ababa, Ethiopia</span>
              </div>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding: 20px 32px; background-color: #F8FAFC; border-top: 1px solid #F1F5F9; text-align: center;">
              <p style="font-size: 11px; color: #64748B; margin: 0 0 4px 0; line-height: 1.4;">
                © ${new Date().getFullYear()} Amana Direct Aid Network. ACSO Registration Certificate No. 4182<br />
                Federal Democratic Republic of Ethiopia Statutory Humanitarian Operator
              </p>
              <p style="font-size: 10px; color: #94A3B8; margin: 0;">
                Sent directly by field operations to recognized contributors.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `;

  const textContent = `
Amana Direct Aid Network · Addis Ababa
==================================================
Donor Appreciation & Impact Recognition

Dear ${name},

On behalf of the vulnerable households and families supported across Addis Ababa, our field coordination team extends our deepest gratitude for your continued partnership with Amana Direct Aid Network.

CONTRIBUTION HIGHLIGHTS:
- Contributor Tier: ${tier}
- Total Active Contribution: ${formattedAmount}
- Recorded Gifts: ${donationCount}

Your support directly funds verified doorstep food baskets, acute malnutrition supplies, and emergency healthcare relief to families in need with full transparency and zero intermediate leakage.

Thank you for your generosity and trust.

Warm regards,
The Amana Direct Aid Network Team
Kirkos Sub-City, Addis Ababa, Ethiopia
ACSO Registration Certificate No. 4182
  `.trim();

  const info = await sendEmail({
    from: process.env.EMAIL_FROM || `"Amana Direct Aid" <${process.env.SMTP_USER}>`,
    to,
    replyTo: process.env.CONTACT_EMAIL || process.env.SMTP_USER,
    subject: emailSubject,
    text: textContent,
    html: htmlContent,
    headers: {
      'Auto-Submitted': 'auto-generated',
      'X-Auto-Response-Suppress': 'All',
    },
  });

  return info;
}

module.exports = {
  transporter,
  sendOtpEmail,
  buildOtpEmailPayload,
  sendContactDispatchEmail,
  sendContactAutoReplyEmail,
  sendDonorThankYouEmail,
};