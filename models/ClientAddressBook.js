import mongoose from "mongoose";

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

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

clientAddressBookSchema.index({ name: 1 });
clientAddressBookSchema.index({ company: 1 });
clientAddressBookSchema.index({ email: 1 });

export default mongoose.model(
    "ClientAddressBook",
    clientAddressBookSchema
);