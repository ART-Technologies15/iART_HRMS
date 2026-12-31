import * as invoiceRepo from "../../repositories/hrms/invoice.repository.js";
import {
    generateInvoiceNumber,
    getServiceCode,
    getTypeCode,
} from "../../helpers/hrms/clientInvoice.helper.js";
import { AppError } from "../../utils/AppError.js";

export const createClientInvoiceNumber = async ({ type, service, serial, invoiceDate, invoiceDueDate }) => {
    const serialNumber = Number(serial);
    if (!Number.isInteger(serialNumber) || serialNumber < 1) {
        throw new AppError("Serial must be a valid positive number.", 400);
    }

    const parsedInvoiceDate = new Date(invoiceDate);
    if (Number.isNaN(parsedInvoiceDate.getTime())) {
        throw new AppError("Invalid invoice date.", 400);
    }

    let parsedDueDate = null;
    if (invoiceDueDate) {
        parsedDueDate = new Date(invoiceDueDate);
        if (Number.isNaN(parsedDueDate.getTime())) {
            throw new AppError("Invalid invoice due date.", 400);
        }
    }

    const typeCode = type ? getTypeCode(type) : "";
    const serviceCode = service ? getServiceCode(service) : "";

    const invoiceNumber = generateInvoiceNumber({
        type: typeCode,
        service: serviceCode,
        invoiceDate: parsedInvoiceDate,
        serial: serialNumber,
    });

    const existingInvoice = await invoiceRepo.findOne({
        $or: [{ invoiceNumber }, { serial: String(serialNumber) }],
    });

    if (existingInvoice) {
        throw new AppError("This invoice already exists.", 409, {
            data: { invoiceNumber: existingInvoice.invoiceNumber },
        });
    }

    const invoice = await invoiceRepo.create({
        type: typeCode,
        service: serviceCode,
        serial: String(serialNumber),
        invoiceNumber,
        invoiceDate: parsedInvoiceDate,
        invoiceDueDate: parsedDueDate,
    });

    return {
        id: invoice._id,
        type: invoice.type,
        service: invoice.service,
        serial: invoice.serial,
        invoiceNumber: invoice.invoiceNumber,
        invoiceDate: invoice.invoiceDate,
        invoiceDueDate: invoice.invoiceDueDate,
        createdAt: invoice.createdAt,
    };
};

export const getNextInvoiceSerial = async () => {
    const maxSerial = await invoiceRepo.getMaxSerial();
    return { serial: String(maxSerial + 1) };
};
