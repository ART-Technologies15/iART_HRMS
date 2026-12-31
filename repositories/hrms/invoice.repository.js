import ClientInvoice from "../../models/hrms/ClientInvoice.js";

/**
 * Pure data-access methods for ClientInvoice collection.
 */

export const findOne = (filter, { lean = true } = {}) => {
    const query = ClientInvoice.findOne(filter);
    return lean ? query.lean() : query;
};

export const create = (data) => ClientInvoice.create(data);

export const getMaxSerial = async () => {
    const [result] = await ClientInvoice.aggregate([
        {
            $addFields: {
                serialNumber: {
                    $convert: { input: "$serial", to: "long", onError: 0, onNull: 0 },
                },
            },
        },
        { $group: { _id: null, maxSerial: { $max: "$serialNumber" } } },
    ]);
    return result?.maxSerial || 0;
};
