import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

const connectDB = async () => {
  try {
    const isProd = process.env.NODE_ENV === "production";
    await mongoose.connect(
      process.env.DB_URI || "mongodb://localhost:27017/attendacePortal",
      {
        // Disable automatic index creation in production; manage indexes via migrations.
        autoIndex: true,
      }
    );
    console.log(`MongoDB Connected Successfully`);
  } catch (error) {
    console.error("DB Connection Failed:", error.message);
    process.exit(1);
  }
};

export default connectDB;
