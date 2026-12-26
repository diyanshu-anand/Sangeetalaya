
import mongoose from "mongoose";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { EJSON } from "bson";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const EXPECTED_USERS = [
    "piyush.notes.test@example.com",
    "piyushmanitiwari500@gmail.com",
];

const BACKUP_FILE = path.resolve(
    __dirname,
    "../../backups/users-backup-2026-12-19T19-16-28-999Z.json"
);

const DRY_RUN = process.argv.includes("--dry-run");
const APPLY = process.argv.includes("--apply");

async function migrateUserRoles() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing.");
        }

        if (DRY_RUN === APPLY) {
            throw new Error(
                "Specify exactly one mode: --dry-run or --apply."
            );
        }

        // Verify backup file before connecting or changing anything.
        if (!fs.existsSync(BACKUP_FILE)) {
            throw new Error("Verified backup file not found.");
        }

        const backup = EJSON.parse(
            fs.readFileSync(BACKUP_FILE, "utf8")
        );

        if (
            backup.database !== "sangeetalaya" ||
            backup.collection !== "users" ||
            backup.totalUsers !== 2 ||
            backup.users?.length !== 2
        ) {
            throw new Error("Backup metadata verification failed.");
        }

        const backupEmails = backup.users
            .map(user => user.email?.toLowerCase())
            .sort();

        if (
            JSON.stringify(backupEmails) !==
            JSON.stringify([...EXPECTED_USERS].sort())
        ) {
            throw new Error("Backup account verification failed.");
        }

        if (
            !backup.users.every(
                user =>
                    user._id &&
                    user._id._bsontype === "ObjectId" &&
                    typeof user.passwordHash === "string" &&
                    user.passwordHash.length > 0
            )
        ) {
            throw new Error("Backup integrity verification failed.");
        }

        console.log("Backup verification: PASSED");

        await mongoose.connect(process.env.MONGO_URI);

        if (mongoose.connection.name !== "sangeetalaya") {
            throw new Error("Unexpected database. Migration stopped.");
        }

        const collection = mongoose.connection.collection("users");
        const users = await collection.find({}).toArray();

        if (users.length !== 2) {
            throw new Error("Unexpected user count. Migration stopped.");
        }

        const actualEmails = users
            .map(user => user.email?.toLowerCase())
            .sort();

        if (
            JSON.stringify(actualEmails) !==
            JSON.stringify([...EXPECTED_USERS].sort())
        ) {
            throw new Error("Unexpected user accounts. Migration stopped.");
        }

        const changes = [];

        for (const user of users) {
            if (
                user.role === "STUDENT" &&
                user.studentType === "ONLINE"
            ) {
                continue;
            }

            if (
                Object.hasOwn(user, "role") ||
                Object.hasOwn(user, "studentType")
            ) {
                throw new Error(
                    `Unexpected existing classification for ${user.email}.`
                );
            }

            changes.push({
                id: user._id,
                email: user.email,
            });
        }

        console.log("Database:", mongoose.connection.name);
        console.log("Existing users:", users.length);
        console.log("Accounts to migrate:", changes.length);
        console.log("\nPlanned changes:");

        console.log(
            JSON.stringify(
                changes.map(user => ({
                    email: user.email,
                    role: "STUDENT",
                    studentType: "ONLINE",
                })),
                null,
                2
            )
        );

        if (DRY_RUN) {
            console.log("\nDRY RUN COMPLETE.");
            console.log("No database records were modified.");
            return;
        }

        // Recheck all target records before performing updates.
        for (const user of changes) {
            const current = await collection.findOne({
                _id: user.id,
                email: user.email,
                role: { $exists: false },
                studentType: { $exists: false },
            });

            if (!current) {
                throw new Error(
                    `Account changed during migration: ${user.email}`
                );
            }
        }

        // Update only the two explicitly approved accounts.
        for (const user of changes) {
            const result = await collection.updateOne(
                {
                    _id: user.id,
                    email: user.email,
                    role: { $exists: false },
                    studentType: { $exists: false },
                },
                {
                    $set: {
                        role: "STUDENT",
                        studentType: "ONLINE",
                    },
                }
            );

            if (result.modifiedCount !== 1) {
                throw new Error(
                    `Update could not be confirmed for ${user.email}.`
                );
            }

            console.log(`Migrated: ${user.email}`);
        }

        const finalUsers = await collection.find({}).toArray();

        const verified = finalUsers.every(
            user =>
                user.role === "STUDENT" &&
                user.studentType === "ONLINE"
        );

        if (!verified) {
            throw new Error("Final migration verification failed.");
        }

        console.log("\nMIGRATION COMPLETED SUCCESSFULLY.");
        console.log("Verified users:", finalUsers.length);

    } catch (error) {
        console.error("\nMigration stopped:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

migrateUserRoles();
