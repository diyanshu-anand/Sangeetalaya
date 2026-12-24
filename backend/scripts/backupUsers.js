
import mongoose from "mongoose";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { EJSON } from "bson";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function backupUsers() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing");
        }

        await mongoose.connect(process.env.MONGO_URI);

        const database = mongoose.connection.db;

        if (!database) {
            throw new Error("Database connection unavailable");
        }

        const users = await database
            .collection("users")
            .find({})
            .toArray();

        const backupDirectory = path.resolve(
            __dirname,
            "../../backups"
        );

        fs.mkdirSync(backupDirectory, { recursive: true });

        const timestamp = new Date()
            .toISOString()
            .replace(/[:.]/g, "-");

        const backupPath = path.join(
            backupDirectory,
            `users-backup-${timestamp}.json`
        );

        const backupData = {
            database: mongoose.connection.name,
            collection: "users",
            exportedAt: new Date(),
            totalUsers: users.length,
            users,
        };

        fs.writeFileSync(
            backupPath,
            EJSON.stringify(backupData, null, 2),
            { flag: "wx" }
        );

        console.log("User backup completed successfully.");
        console.log("Database:", mongoose.connection.name);
        console.log("Total users:", users.length);
        console.log("Backup file:", backupPath);

    } catch (error) {
        console.error("Backup failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

backupUsers();
