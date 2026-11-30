import nodemailer from "nodemailer";
import { checkRateLimit, isValidSafeEmail } from "@/lib/rate-limit";

// Helper to safely format the base URL and avoid double trailing slashes (//verify-email)
function getBaseUrl() {
    return process.env.NEXTAUTH_URL?.replace(/\/$/, "") || "http://localhost:3000";
}

function createGmailTransporter() {
    const userEmail = process.env.EMAIL_USER?.trim();
    // Safely parse the password. Google App passwords often copy with spaces (e.g. "xxxx xxxx xxxx xxxx").
    // We strip all spaces here to guarantee Nodemailer's SMTP authentication doesn't fail.
    const appPassword = process.env.EMAIL_PASS?.replace(/\s+/g, "");

    if (!userEmail || !appPassword) {
        console.error("❌ EMAIL_USER or EMAIL_PASS is not set.");
        return null;
    }

    const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: {
            user: userEmail,
            pass: appPassword,
        },
        tls: {
            minVersion: "TLSv1.2",
        },
    });

    return { userEmail, transporter };
}

function checkGlobalEmailQuota(): boolean {
    const hourly = checkRateLimit("global:gmail:hourly", 30, 60 * 60 * 1000);
    if (!hourly.allowed) {
        console.warn("[SECURITY] Global hourly Gmail rate limit exceeded — email send blocked.");
        return false;
    }

    const daily = checkRateLimit("global:gmail:daily", 100, 24 * 60 * 60 * 1000);
    if (!daily.allowed) {
        console.warn("[SECURITY] Global daily Gmail rate limit exceeded — email send blocked.");
        return false;
    }

    return true;
}

export async function sendVerificationEmail(to: string, token: string): Promise<{ success: boolean; error?: string }> {
    if (!isValidSafeEmail(to)) {
        console.warn("[SECURITY] Blocked verification email to invalid or unsafe address.");
        return { success: false, error: "Invalid recipient email address." };
    }

    if (!checkGlobalEmailQuota()) {
        return { success: false, error: "Email service temporarily rate-limited. Please try again later." };
    }

    const mailer = createGmailTransporter();
    if (!mailer) {
        return { success: false, error: "Email configuration missing." };
    }

    const recipient = to.trim().toLowerCase();
    const baseUrl = getBaseUrl();
    const verificationUrl = `${baseUrl}/verify-email?token=${token}`;

    try {
        await mailer.transporter.sendMail({
            from: `"Volunteer Crux" <${mailer.userEmail}>`,
            to: recipient,
            subject: "Verify Your Email - Volunteer Crux",
            html: `
                <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                  <h2 style="color: #4CAF50;">Welcome to Volunteer Crux!</h2>
                  <p>Hello,</p>
                  <p>Thank you for registering. Please verify your email address to get started.</p>
                  <div style="text-align: center; margin: 30px 0;">
                    <a href="${verificationUrl}" style="background-color: #4CAF50; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">Verify Email</a>
                  </div>
                  <p>Or click this link: <a href="${verificationUrl}">${verificationUrl}</a></p>
                  <p>This link will expire in 24 hours.</p>
                </div>
            `,
        });

        console.log(`✅ Verification email sent to ${recipient} via Gmail`);
        return { success: true };
    } catch (error: any) {
        console.error("❌ Error sending verification email (Gmail):", error);
        return { success: false, error: error.message || "Unknown error" };
    }
}

export async function sendPasswordResetEmail(to: string, token: string) {
    if (!isValidSafeEmail(to)) {
        console.warn("[SECURITY] Blocked password reset email to invalid or unsafe address.");
        return false;
    }

    if (!checkGlobalEmailQuota()) {
        return false;
    }

    const mailer = createGmailTransporter();
    if (!mailer) {
        return false;
    }

    const recipient = to.trim().toLowerCase();
    const baseUrl = getBaseUrl();
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;

    try {
        await mailer.transporter.sendMail({
            from: `"Volunteer Crux Support" <${mailer.userEmail}>`,
            to: recipient,
            subject: "Reset Your Password - Volunteer Crux",
            html: `
                <div style="font-family: Arial, sans-serif; padding: 20px; color: #333;">
                    <h2>Password Reset Request</h2>
                    <p>Hello,</p>
                    <p>We received a request to reset your password. If you didn't make this request, you can safely ignore this email.</p>
                    <p style="text-align: center; margin: 30px 0;">
                        <a href="${resetUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 5px; font-weight: bold;">Reset Password</a>
                    </p>
                    <p>Or copy and paste this link:</p>
                    <p><a href="${resetUrl}">${resetUrl}</a></p>
                    <p>This link expires in 1 hour.</p>
                    <br>
                    <p>Best regards,<br>The Volunteer Crux Team</p>
                </div>
            `,
        });

        console.log(`✅ Password reset email sent to ${recipient} via Gmail`);
        return true;
    } catch (error) {
        console.error("❌ Error sending password reset email (Gmail):", error);
        return false;
    }
}
