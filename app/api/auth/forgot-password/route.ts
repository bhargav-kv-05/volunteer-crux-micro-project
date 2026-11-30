import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/mongodb";
import User from "@/models/User";
import crypto from "crypto";
import { sendPasswordResetEmail } from "@/lib/email";
import { checkRateLimit, getClientIp, isValidSafeEmail } from "@/lib/rate-limit";

export async function POST(req: Request) {
    try {
        const ip = getClientIp(req);
        const ipLimit = checkRateLimit(`forgot:ip:${ip}`, 5, 15 * 60 * 1000);
        if (!ipLimit.allowed) {
            return NextResponse.json(
                { message: "Too many password reset requests. Please try again later." },
                {
                    status: 429,
                    headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
                }
            );
        }

        const { email } = await req.json();

        if (!email || !isValidSafeEmail(email)) {
            return NextResponse.json({ message: "Please provide a valid email address." }, { status: 400 });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const emailLimit = checkRateLimit(`forgot:email:${normalizedEmail}`, 2, 15 * 60 * 1000);
        if (!emailLimit.allowed) {
            return NextResponse.json(
                { message: "Too many password reset requests. Please try again later." },
                {
                    status: 429,
                    headers: { "Retry-After": String(emailLimit.retryAfterSeconds) },
                }
            );
        }

        await connectToDatabase();
        const user = await User.findOne({ email: normalizedEmail });

        if (!user) {
            // Rate limiting/Security: Don't reveal if user exists or not
            return NextResponse.json({ message: "If an account exists for that email, we have sent password reset instructions." }, { status: 200 });
        }

        // Generate reset token
        const resetToken = crypto.randomBytes(32).toString("hex");
        // Token expires in 1 hour
        const passwordResetExpires = Date.now() + 3600000;

        user.resetPasswordToken = resetToken;
        user.resetPasswordExpires = passwordResetExpires;
        await user.save();

        // Send real email
        const emailSent = await sendPasswordResetEmail(user.email, resetToken);

        if (!emailSent) {
            console.error("Failed to send password reset email.");
            // We still return 200 to user to avoid leaking system state, but log the error
        }

        return NextResponse.json({ message: "If an account exists for that email, we have sent password reset instructions." }, { status: 200 });

    } catch (error) {
        console.error("Forgot Password Error:", error);
        return NextResponse.json({ message: "Internal Server Error" }, { status: 500 });
    }
}
