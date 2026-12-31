import express from "express";
import {
    createClientAddress,
    getClientAddresses,
    getClientAddressById,
    updateClientAddress,
    setClientPassword,
    toggleClientStatus,
    deleteClientAddress,
} from "../../controller/hrms/clientAddressBook.controller.js";
import { protect } from "../../middleware/authMiddleware.js";
import { authorizeRoles } from "../../middleware/hrms/rbacMiddleware.js";
import { ADMIN_ONLY } from "../../constants/roles.js";
import { validate } from "../../middleware/validate.js";
import {
    clientIdParamSchema,
    createClientAddressSchema,
    setClientPasswordSchema,
    toggleClientStatusSchema,
    updateClientAddressSchema,
} from "../../validators/hrms/clientAddressBook.validator.js";

const router = express.Router();

router.use(protect);
router.use(
    authorizeRoles(ADMIN_ONLY, {
        message: "Only Admin can access the Client Address Book",
        caseInsensitive: true,
    })
);

router.post("/", validate(createClientAddressSchema, { errorMode: "firstMessage" }), createClientAddress);
router.get("/", getClientAddresses);
router.get("/:id", validate(clientIdParamSchema, { errorMode: "firstMessage" }), getClientAddressById);
router.patch("/:id", validate(updateClientAddressSchema, { errorMode: "firstMessage" }), updateClientAddress);
router.patch("/:id/password", validate(setClientPasswordSchema, { errorMode: "firstMessage" }), setClientPassword);
router.patch("/:id/status", validate(toggleClientStatusSchema, { errorMode: "firstMessage" }), toggleClientStatus);
router.delete("/:id", validate(clientIdParamSchema, { errorMode: "firstMessage" }), deleteClientAddress);

export default router;
