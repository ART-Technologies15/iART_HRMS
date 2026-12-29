import express from "express";
import {
    createClientAddress,
    getClientAddresses,
    getClientAddressById,
    updateClientAddress,
    deleteClientAddress,
} from "../controller/clientAddressBook.controller.js";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import { ADMIN_ONLY } from "../constants/roles.js";
import { validate } from "../middleware/validate.js";
import {
    clientIdParamSchema,
    createClientAddressSchema,
    updateClientAddressSchema,
} from "../validators/clientAddressBook.validator.js";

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
router.delete("/:id", validate(clientIdParamSchema, { errorMode: "firstMessage" }), deleteClientAddress);

export default router;
