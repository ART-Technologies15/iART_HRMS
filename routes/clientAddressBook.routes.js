import express from "express";

import {
    createClientAddress,
    getClientAddresses,
    getClientAddressById,
    updateClientAddress,
    deleteClientAddress,
} from "../controller/clientAddressBook.controller.js";

// Import your existing authentication middleware if required
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post("/", createClientAddress);

router.get("/", getClientAddresses);

router.get("/:id", getClientAddressById);

router.patch("/:id", updateClientAddress);

router.delete("/:id", deleteClientAddress);

export default router;