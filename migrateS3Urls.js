import mongoose from "mongoose";

// ==========================================
// DATABASE CONFIGURATION
// ==========================================

const MONGODB_URI = "mongodb://127.0.0.1:27017/iART-HRMS";

// ==========================================
// S3 CONFIGURATION
// ==========================================

const OLD_S3_URL =
    "https://hrms-art.s3.ap-south-1.amazonaws.com/iART/";

const NEW_S3_URL =
    "https://digi-shop-iart.s3.ap-south-1.amazonaws.com/hrms-art/iART/";

// ==========================================
// MIGRATION CONFIGURATION
// ==========================================

const BATCH_SIZE = 500;

// Default: Preview only
// Pass --apply to update MongoDB
const APPLY_CHANGES = process.argv.includes("--apply");

// ==========================================
// RECURSIVE URL REPLACEMENT
// ==========================================

function replaceS3Urls(value) {
    let replacements = 0;

    function traverse(current) {
        if (typeof current === "string") {
            const count = current.split(OLD_S3_URL).length - 1;

            if (count > 0) {
                replacements += count;

                return current.replaceAll(
                    OLD_S3_URL,
                    NEW_S3_URL
                );
            }

            return current;
        }

        if (Array.isArray(current)) {
            return current.map(traverse);
        }

        if (
            current &&
            typeof current === "object" &&
            (
                Object.getPrototypeOf(current) === Object.prototype ||
                Object.getPrototypeOf(current) === null
            )
        ) {
            const result = {};

            for (const [key, val] of Object.entries(current)) {
                result[key] = traverse(val);
            }

            return result;
        }

        return current;
    }

    return {
        value: traverse(value),
        replacements
    };
}

// ==========================================
// MIGRATION
// ==========================================

async function migrateS3Urls() {
    try {
        if (!MONGODB_URI) {
            throw new Error("MongoDB URI is missing.");
        }

        if (
            !OLD_S3_URL ||
            !NEW_S3_URL ||
            OLD_S3_URL === NEW_S3_URL
        ) {
            throw new Error("Invalid S3 URL configuration.");
        }

        console.log("\nConnecting to MongoDB...");

        await mongoose.connect(MONGODB_URI);

        const db = mongoose.connection.db;

        console.log("Connected database:", db.databaseName);
        console.log("Old S3 URL:", OLD_S3_URL);
        console.log("New S3 URL:", NEW_S3_URL);
        console.log("Mode:", APPLY_CHANGES ? "LIVE UPDATE" : "DRY RUN");

        const collections = await db.listCollections().toArray();

        let totalDocuments = 0;
        let totalReplacements = 0;

        for (const collectionInfo of collections) {
            const collectionName = collectionInfo.name;

            if (collectionName.startsWith("system.")) continue;

            const collection = db.collection(collectionName);

            console.log(`\nScanning collection: ${collectionName}`);

            let batch = [];
            let documentsFound = 0;
            let replacementsFound = 0;

            const cursor = collection.find({});

            for await (const document of cursor) {
                const changes = {};
                let documentReplacements = 0;

                for (const [key, value] of Object.entries(document)) {
                    if (key === "_id") continue;

                    const result = replaceS3Urls(value);

                    if (result.replacements > 0) {
                        changes[key] = result.value;
                        documentReplacements += result.replacements;
                    }
                }

                if (documentReplacements > 0) {
                    documentsFound++;
                    replacementsFound += documentReplacements;

                    if (APPLY_CHANGES) {
                        batch.push({
                            updateOne: {
                                filter: { _id: document._id },
                                update: { $set: changes }
                            }
                        });

                        if (batch.length >= BATCH_SIZE) {
                            await collection.bulkWrite(batch, {
                                ordered: false
                            });

                            batch = [];
                        }
                    }
                }
            }

            if (APPLY_CHANGES && batch.length > 0) {
                await collection.bulkWrite(batch, {
                    ordered: false
                });
            }

            totalDocuments += documentsFound;
            totalReplacements += replacementsFound;

            console.log({
                collection: collectionName,
                documentsFound,
                replacementsFound,
                status: APPLY_CHANGES ? "UPDATED" : "PREVIEW"
            });
        }

        console.log("\n========== MIGRATION SUMMARY ==========");
        console.log("Database:", db.databaseName);
        console.log("Documents found:", totalDocuments);
        console.log("URL replacements:", totalReplacements);
        console.log("Mode:", APPLY_CHANGES ? "LIVE UPDATE" : "DRY RUN");

        console.log("\nMigration completed.");

    } catch (error) {
        console.error("\nMigration failed:", error);
        process.exitCode = 1;

    } finally {
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect();
        }
    }
}

migrateS3Urls();
