// models/ClientInvoice.js
import mongoose from "mongoose";

const clientInvoiceSchema = new mongoose.Schema(
    {
        type: {
            type: String,
            default: "",
            trim: true,
        },

        service: {
            type: String,
            default: "",
            trim: true,
            uppercase: true,
        },

        serial: {
            type: String,
            required: true,
            trim: true,
        },

        invoiceNumber: {
            type: String,
            required: true,
            trim: true,
            unique: true,
        },

        invoiceDate: {
            type: Date,
            required: true,
        },

        invoiceDueDate: {
            type: Date,
            default: null,
        },
    },
    {
        timestamps: true,
    }
);

// Same serial cannot be used again for the same type + service
clientInvoiceSchema.index(
    {
        serial: 1,
    },
    {
        unique: true,
        name: "unique_serial",
    }
);

export default mongoose.model("ClientInvoice", clientInvoiceSchema);