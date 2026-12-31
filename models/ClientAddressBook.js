import mongoose from "mongoose";
import bcrypt from "bcryptjs";

const stripPasswordHash = (_doc, ret) => {
    delete ret.passwordHash;
    return ret;
};

const clientAddressBookSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: [true, "Client name is required"],
            trim: true,
            maxlength: 150,
        },

        company: {
            type: String,
            trim: true,
            maxlength: 200,
            default: "",
        },

        address: {
            type: String,
            trim: true,
            default: "",
            maxlength: 1000,
        },

        email: {
            type: String,
            trim: true,
            lowercase: true,
            default: "",
            maxlength: 254,
        },

        phone: {
            type: String,
            trim: true,
            default: "",
            maxlength: 30,
        },

        // Hidden from queries, responses, and JSON serialization by default.
        // Only selected explicitly inside the common auth service.
        passwordHash: {
            type: String,
            default: null,
            select: false,
        },

        isActive: {
            type: Boolean,
            default: true,
            index: true,
        },

        isDeleted: {
            type: Boolean,
            default: false,
            index: true,
        },

        deletedAt: {
            type: Date,
            default: null,
        },

        deletedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null,
        },

        mustChangePassword: {
            type: Boolean,
            default: false,
        },

        passwordChangedAt: {
            type: Date,
            default: null,
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
    },
    {
        timestamps: true,
        toJSON: { transform: stripPasswordHash },
        toObject: { transform: stripPasswordHash },
    }
);

clientAddressBookSchema.methods.matchPassword = async function (enteredPassword) {
    if (!this.passwordHash) return false;
    return bcrypt.compare(enteredPassword, this.passwordHash);
};

clientAddressBookSchema.index({ name: 1 });
clientAddressBookSchema.index({ company: 1 });
clientAddressBookSchema.index({ email: 1 });
// Enforce unique email only for clients that have a password login configured.
clientAddressBookSchema.index(
    { email: 1 },
    {
        unique: true,
        name: "unique_client_login_email",
        partialFilterExpression: {
            passwordHash: { $type: "string" },
            email: { $gt: "" },
        },
    }
);

export default mongoose.model("ClientAddressBook", clientAddressBookSchema);
