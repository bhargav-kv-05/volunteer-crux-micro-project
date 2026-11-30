import { NextResponse } from "next/server";
import crypto from "crypto";
import { connectToDatabase } from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { sendVerificationEmail } from "@/lib/email";
import { checkRateLimit, getClientIp, isValidSafeEmail } from "@/lib/rate-limit";

export async function POST(req: Request) {
    try {
        const ip = getClientIp(req);
        const ipLimit = checkRateLimit(`register:ip:${ip}`, 5, 15 * 60 * 1000);
        if (!ipLimit.allowed) {
            return NextResponse.json(
                { message: "Too many registration attempts. Please try again later." },
                {
                    status: 429,
                    headers: { "Retry-After": String(ipLimit.retryAfterSeconds) },
                }
            );
        }

        const { name, email, password } = await req.json();

        // 1. Validate data
        if (!name || !email || !password) {
            return NextResponse.json(
                { message: "All fields are required." },
                { status: 400 }
            );
        }

        if (!isValidSafeEmail(email)) {
            return NextResponse.json(
                { message: "Please provide a valid email address." },
                { status: 400 }
            );
        }

        const normalizedEmail = email.trim().toLowerCase();

        const emailLimit = checkRateLimit(`register:email:${normalizedEmail}`, 2, 15 * 60 * 1000);
        if (!emailLimit.allowed) {
            return NextResponse.json(
                { message: "Too many registration attempts for this email. Please try again later." },
                {
                    status: 429,
                    headers: { "Retry-After": String(emailLimit.retryAfterSeconds) },
                }
            );
        }

        // 2. Connect to DB
        await connectToDatabase();

        // 3. Check if user already exists
        const existingUser = await User.findOne({ email: normalizedEmail });
        if (existingUser) {
            return NextResponse.json(
                { message: "User already exists." },
                { status: 400 }
            );
        }

        // 4. Hash the password (Security!)
        const hashedPassword = await bcrypt.hash(password, 10);

        // 5. Create Verification Token
        const verifyToken = crypto.randomBytes(32).toString("hex");
        const verifyTokenExpiry = Date.now() + 24 * 60 * 60 * 1000; // 24 hours

        // 6. Create the User (Unverified) - Public signup is always restricted to volunteer
        await User.create({
            name,
            email: normalizedEmail,
            password: hashedPassword,
            role: "volunteer",
            isVerified: false,
            verifyToken,
            verifyTokenExpiry,
        });

        // 7. Send Real Verification Email
        console.log(`Attempting to send verification email to: ${normalizedEmail}`);
        const result = await sendVerificationEmail(normalizedEmail, verifyToken);
        console.log(`Email sending result: ${JSON.stringify(result)}`);

        if (!result.success) {
            return NextResponse.json(
                { message: `Registration successful, but failed to send verification email. Error: ${result.error}` },
                { status: 201 } // Still created user, just email failed
            );
        }

        return NextResponse.json(
            { message: "Registration successful! Please check your email to verify your account." },
            { status: 201 }
        );
    } catch (error) {
        return NextResponse.json(
            { message: "An error occurred while registering the user." },
            { status: 500 }
        );
    }
}
