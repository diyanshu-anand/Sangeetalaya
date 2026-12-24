
import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

async function inspectUsers() {
    try {
        await mongoose.connect(process.env.MONGO_URI);

        const users = await mongoose.connection
            .collection("users")
            .find({})
            .toArray();

        const result = users.map((user) => ({
            name: user.name,
            roleExists: Object.hasOwn(user, "role"),
            role: user.role ?? null,
            studentTypeExists: Object.hasOwn(user, "studentType"),
            studentType: user.studentType ?? null,
        }));

        console.log(JSON.stringify(result, null, 2));

    } catch (error) {
        console.error("Inspection failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
    }
}

inspectUsers();