
import mongoose from "mongoose";
import dotenv from "dotenv";
import bcryptjs from "bcryptjs";
import User from "../models/User.js";
import readline from "readline";

dotenv.config();

const ADMIN_NAME = "Piyushmani Tiwari";
const ADMIN_EMAIL = "piyushmanitiwari50@gmail.com";

function askHidden(question) {
    return new Promise((resolve, reject) => {
        if (!process.stdin.isTTY || !process.stdin.setRawMode) {
            reject(new Error("Run this script in a VS Code terminal."));
            return;
        }

        readline.emitKeypressEvents(process.stdin);
        process.stdin.setRawMode(true);
        process.stdin.resume();

        let value = "";

        process.stdout.write(question);

        const cleanup = () => {
            process.stdin.removeListener("keypress", onKeypress);
            process.stdin.setRawMode(false);
            process.stdout.write("\n");
        };

        const onKeypress = (character, key) => {
            if (key.ctrl && key.name === "c") {
                cleanup();
                reject(new Error("Password entry cancelled."));
                return;
            }

            if (key.name === "return") {
                cleanup();
                resolve(value);
                return;
            }

            if (key.name === "backspace") {
                value = value.slice(0, -1);
                return;
            }

            if (
                character &&
                !key.ctrl &&
                !key.meta &&
                character.length === 1
            ) {
                value += character;
            }
        };

        process.stdin.on("keypress", onKeypress);
    });
}

async function createInitialAdmin() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing.");
        }

        await mongoose.connect(process.env.MONGO_URI);

        if (mongoose.connection.name !== "sangeetalaya") {
            throw new Error("Unexpected database. Operation stopped.");
        }

        const existingUser = await User.findOne({
            email: ADMIN_EMAIL,
        });

        if (existingUser) {
            throw new Error(
                "This email is already registered. No account was changed."
            );
        }

        console.log("Initial Admin Account Setup");
        console.log("Name:", ADMIN_NAME);
        console.log("Email:", ADMIN_EMAIL);
        console.log("Role: ADMIN");

        const password = await askHidden(
            "Enter Admin password (hidden): "
        );

        if (password.length < 12) {
            throw new Error(
                "Password must contain at least 12 characters."
            );
        }

        const confirmPassword = await askHidden(
            "Confirm Admin password (hidden): "
        );

        if (password !== confirmPassword) {
            throw new Error("Passwords do not match.");
        }

        const passwordHash = await bcryptjs.hash(password, 12);

        const admin = new User({
            name: ADMIN_NAME,
            email: ADMIN_EMAIL,
            passwordHash,
            role: "ADMIN",
        });

        await admin.save();

        console.log("\nAdmin account created successfully.");
        console.log("User ID:", admin._id.toString());
        console.log("Email:", admin.email);
        console.log("Role:", admin.role);

    } catch (error) {
        console.error("\nAdmin provisioning failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

createInitialAdmin();
