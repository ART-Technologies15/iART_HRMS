const TYPE_CODES = {
    DOM: "DOM",
    "DOM - DOMESTIC INVOICE": "DOM",

    INT: "INT",
    "INT - INTERNATIONAL INVOICE": "INT",
};

const SERVICE_CODES = {
    CS: "CS",
    "CS - CONSULTANCY SERVICES": "CS",

    DS: "DS",
    "DS - DIGISHOP": "DS",

    IT: "IT",
    "IT - IT SERVICES": "IT",

    MS: "MS",
    "MS - MANAGEMENT SERVICES": "MS",
};

export const getTypeCode = (type) => {
    if (!type) return "";

    const normalized = type.trim().toUpperCase();

    return TYPE_CODES[normalized] || normalized;
};

export const getServiceCode = (service) => {
    if (!service) return "";

    const normalized = service.trim().toUpperCase();

    return SERVICE_CODES[normalized] || normalized;
};

export const generateInvoiceNumber = ({
    type,
    service,
    invoiceDate,
    serial,
    includeMonthYear = true,
    includeSerial = true,
}) => {
    const parts = ["IART"];

    const typeCode = getTypeCode(type);
    const serviceCode = getServiceCode(service);

    if (typeCode) parts.push(typeCode);
    if (serviceCode) parts.push(serviceCode);

    if (includeMonthYear && invoiceDate) {
        const date = new Date(invoiceDate);

        if (!Number.isNaN(date.getTime())) {
            const month = String(date.getUTCMonth() + 1).padStart(2, "0");
            const year = String(date.getUTCFullYear()).slice(-2);

            parts.push(`${month}${year}`);
        }
    }

    if (includeSerial && serial !== undefined && serial !== null && serial !== "") {
        parts.push(String(serial));
    }

    return parts.join("-");
};