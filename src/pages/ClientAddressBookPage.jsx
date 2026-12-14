import React, { useEffect, useRef, useState } from "react";
import {
    Search,
    Plus,
    Pencil,
    Trash2,
    Building2,
    Mail,
    Phone,
    MapPin,
    X,
    Loader2,
    ContactRound,
    MoreVertical
} from "lucide-react";

import { toast } from "react-toastify";
import { useAuth } from "../context/AuthContext";

import CustomTable from "../components/CustomTable";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import ActionDropdown from "../reusableComponents/ActionDropdown";

import {
    getClientAddresses,
    createClientAddress,
    updateClientAddress,
    deleteClientAddress,
} from "../api/clientAddressBookApi";

// ======================================================
// HELPERS
// ======================================================

const INITIAL_FORM = {
    name: "",
    company: "",
    address: "",
    email: "",
    phone: "",
};

const extractClients = (response) => {
    return (
        response?.data?.clients ||
        response?.clients ||
        []
    );
};

const formatDate = (value) => {
    if (!value) return "-";

    const date = new Date(value);

    return Number.isNaN(date.getTime())
        ? "-"
        : date.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
};

// ======================================================
// ADD / EDIT MODAL
// ======================================================

const ClientAddressModal = ({
    open,
    onClose,
    onSubmit,
    initialData,
    loading,
}) => {
    const [form, setForm] = useState(INITIAL_FORM);

    useEffect(() => {
        if (!open) return;

        setForm({
            name: initialData?.name || "",
            company: initialData?.company || "",
            address: initialData?.address || "",
            email: initialData?.email || "",
            phone: initialData?.phone || "",
        });
    }, [open, initialData]);

    if (!open) return null;

    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((prev) => ({
            ...prev,
            [name]: value,
        }));
    };

    const handleSubmit = (event) => {
        event.preventDefault();

        if (!form.name.trim()) {
            toast.error("Please enter client name.");
            return;
        }

        onSubmit({
            name: form.name.trim(),
            company: form.company.trim(),
            address: form.address.trim(),
            email: form.email.trim(),
            phone: form.phone.trim(),
        });
    };

    const inputClass =
        "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100";

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-3 backdrop-blur-[2px]">
            <div className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">

                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <div>
                        <h2 className="text-lg font-semibold text-slate-800">
                            {initialData ? "Edit Client" : "Add New Client"}
                        </h2>

                        <p className="mt-0.5 text-xs text-slate-500">
                            Manage client contact and billing details.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        disabled={loading}
                        className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                    >
                        <X size={20} />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4 p-5">

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Client Name <span className="text-red-500">*</span>
                        </label>

                        <input
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            placeholder="Enter client name"
                            maxLength={150}
                            required
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Company
                        </label>

                        <input
                            name="company"
                            value={form.company}
                            onChange={handleChange}
                            placeholder="Enter company name"
                            maxLength={200}
                            className={inputClass}
                        />
                    </div>

                    <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                            Address
                        </label>

                        <textarea
                            name="address"
                            value={form.address}
                            onChange={handleChange}
                            placeholder="Enter complete address"
                            rows={3}
                            maxLength={1000}
                            className={`${inputClass} resize-none`}
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                Email ID
                            </label>

                            <input
                                type="email"
                                name="email"
                                value={form.email}
                                onChange={handleChange}
                                placeholder="client@example.com"
                                maxLength={254}
                                className={inputClass}
                            />
                        </div>

                        <div>
                            <label className="mb-1.5 block text-sm font-medium text-slate-700">
                                Phone Number
                            </label>

                            <input
                                type="tel"
                                name="phone"
                                value={form.phone}
                                onChange={handleChange}
                                placeholder="+91 9876543210"
                                maxLength={30}
                                className={inputClass}
                            />
                        </div>

                    </div>

                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">

                        <button
                            type="button"
                            onClick={onClose}
                            disabled={loading}
                            className="rounded-lg cursor-pointer border border-slate-200 px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                            Cancel
                        </button>

                        <button
                            type="submit"
                            disabled={loading}
                            className="inline-flex items-center gap-2 cursor-pointer rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            {loading && (
                                <Loader2 size={16} className="animate-spin" />
                            )}

                            {initialData ? "Save Changes" : "Add Client"}
                        </button>

                    </div>
                </form>
            </div>
        </div>
    );
};

// ======================================================
// MAIN PAGE
// ======================================================

const ClientAddressBookPage = () => {
    const { user } = useAuth();

    const [clients, setClients] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [searchInput, setSearchInput] = useState("");
    const [search, setSearch] = useState("");

    const [page, setPage] = useState(1);
    const [rowsPerPage, setRowsPerPage] = useState(20);
    const [totalPages, setTotalPages] = useState(1);
    const [totalRecords, setTotalRecords] = useState(0);

    const [modalOpen, setModalOpen] = useState(false);
    const [selectedClient, setSelectedClient] = useState(null);
    const [deleteClient, setDeleteClient] = useState(null);

    const searchDebounceRef = useRef(null);

    // ==================================================
    // ADMIN ACCESS
    // ==================================================

    const isAdmin = user?.role?.toLowerCase() === "admin";

    // ==================================================
    // SEARCH DEBOUNCE
    // ==================================================

    useEffect(() => {
        if (searchDebounceRef.current) {
            clearTimeout(searchDebounceRef.current);
        }

        searchDebounceRef.current = setTimeout(() => {
            setPage(1);
            setSearch(searchInput.trim());
        }, 400);

        return () => clearTimeout(searchDebounceRef.current);
    }, [searchInput]);

    // ==================================================
    // FETCH CLIENTS
    // ==================================================

    const fetchClients = async () => {
        try {
            setLoading(true);

            const response = await getClientAddresses({
                page,
                limit: rowsPerPage,
                search,
            });

            if (!response?.success) {
                toast.error(
                    response?.message || "Failed to load clients"
                );
                setClients([]);
                return;
            }

            setClients(extractClients(response));

            const pagination =
                response?.data?.pagination ||
                response?.pagination ||
                {};

            setTotalPages(pagination.totalPages || 1);
            setTotalRecords(pagination.total || 0);

        } catch {
            toast.error("Server error while fetching clients");
            setClients([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        if (isAdmin) {
            fetchClients();
        } else {
            setLoading(false);
        }

        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAdmin, page, rowsPerPage, search]);

    // ==================================================
    // OPEN MODAL
    // ==================================================

    const openCreateModal = () => {
        setSelectedClient(null);
        setModalOpen(true);
    };

    const openEditModal = (client) => {
        setSelectedClient(client);
        setModalOpen(true);
    };

    // ==================================================
    // CREATE / UPDATE CLIENT
    // ==================================================

    const handleSaveClient = async (formData) => {
        try {
            setSaving(true);

            const response = selectedClient
                ? await updateClientAddress(selectedClient._id, formData)
                : await createClientAddress(formData);

            if (!response?.success) {
                toast.error(
                    response?.message || "Unable to save client"
                );
                return;
            }

            toast.success(
                selectedClient
                    ? "Client updated successfully"
                    : "Client added successfully"
            );

            setModalOpen(false);
            setSelectedClient(null);

            await fetchClients();

        } catch {
            toast.error("Server error while saving client");
        } finally {
            setSaving(false);
        }
    };

    // ==================================================
    // DELETE CLIENT
    // ==================================================

    const handleDeleteClient = async () => {
        if (!deleteClient?._id) return;

        try {
            const response = await deleteClientAddress(deleteClient._id);

            if (!response?.success) {
                toast.error(
                    response?.message || "Unable to delete client"
                );
                return;
            }

            toast.success("Client deleted successfully");

            if (clients.length === 1 && page > 1) {
                setPage((prev) => prev - 1);
            } else {
                await fetchClients();
            }

        } catch {
            toast.error("Server error while deleting client");
        } finally {
            setDeleteClient(null);
        }
    };

    // ==================================================
    // TABLE COLUMNS
    // ==================================================

    const columns = [
        {
            label: "Client",
            accessor: "name",
            render: (_, row) => (
                <div className="flex min-w-[200px] items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
                        <ContactRound size={19} />
                    </div>

                    <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-800">
                            {row.name || "-"}
                        </p>

                        <p className="mt-0.5 truncate text-xs text-slate-500">
                            {row.company || "Individual Client"}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            label: "Address",
            accessor: "address",
            render: (value) => (
                <div className="flex min-w-[200px] max-w-[280px] items-start gap-2 text-sm text-slate-600">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-slate-400" />
                    <span className="line-clamp-2 whitespace-pre-line">
                        {value || "-"}
                    </span>
                </div>
            ),
        },
        {
            label: "Contact",
            accessor: "email",
            render: (_, row) => (
                <div className="flex min-w-[200px] items-center gap-3">
                    <div className="min-w-0">
                        <p className="flex min-w-[170px] items-center gap-2 text-sm text-slate-600">
                            <Mail size={15} className="shrink-0 text-slate-400" />
                            <span className="truncate">{row.email || "-"}</span>
                        </p>

                        <p className="mt-0.5 flex min-w-[170px] items-center gap-2 text-xs text-slate-500">
                            <Phone size={15} className="shrink-0 text-slate-400" />
                            <span>{row.phone || "-"}</span>
                        </p>
                    </div>
                </div>
            ),
        },
        {
            label: "Added On",
            accessor: "createdAt",
            render: (value) => (
                <span className="whitespace-nowrap text-sm text-slate-500">
                    {formatDate(value)}
                </span>
            ),
        },
        {
            label: "Actions",
            accessor: "actions",
            render: (_, row) => (
                <div onClick={(event) => event.stopPropagation()}>
                    <ActionDropdown
                        openOn="click"
                        triggerIcon={MoreVertical}
                        triggerClassName="inline-flex h-8 w-8 items-center justify-center rounded-md border border-gray-200 text-gray-600 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-600"
                        actions={[
                            {
                                label: "Edit Client",
                                icon: Pencil,
                                onClick: () => openEditModal(row),
                            },
                            {
                                divider: true,
                            },
                            {
                                label: "Delete Client",
                                icon: Trash2,
                                className: "text-red-600 hover:bg-red-50 cursor-pointer",
                                onClick: () => setDeleteClient(row),
                            },
                        ]}
                    />
                </div>
            ),
        },
    ];

    // ==================================================
    // ACCESS DENIED
    // ==================================================

    if (!isAdmin) {
        return (
            <div className="flex min-h-[60vh] items-center justify-center">
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
                        <Building2 size={22} />
                    </div>

                    <h2 className="mt-4 text-lg font-semibold text-slate-800">
                        Access Restricted
                    </h2>

                    <p className="mt-1 text-sm text-slate-500">
                        Only Admin users can access the Client Address Book.
                    </p>
                </div>
            </div>
        );
    }

    // ==================================================
    // RENDER
    // ==================================================

    const tableData = clients.map((client) => ({
        ...client,
        actions: "",
    }));

    return (
        <div className="min-h-screen max-w-full space-y-6 overflow-x-hidden bg-[#F3F8FB]">

            {/* PAGE HEADER */}

            <div>
                <h1 className="text-xl font-semibold text-gray-800 sm:text-2xl">
                    Client Address Book ( {totalRecords ? totalRecords : 0} )
                </h1>

                <p className="mt-1 text-sm text-gray-500">
                    Manage client contact details for your invoices.
                </p>
            </div>

            {/* SEARCH AND ADD */}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

                <div className="relative w-full sm:max-w-md">
                    <input
                        type="text"
                        placeholder="Search name, company, email, phone..."
                        value={searchInput}
                        onChange={(event) => setSearchInput(event.target.value)}
                        className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 pl-10 pr-10 text-sm outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                    />

                    <Search
                        size={18}
                        className="pointer-events-none absolute left-3 top-3 text-gray-400"
                    />

                    {searchInput && (
                        <button
                            type="button"
                            onClick={() => setSearchInput("")}
                            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700 cursor-pointer"
                            title="Clear search"
                            aria-label="Clear search"
                        >
                            <X size={16} />
                        </button>
                    )}
                </div>

                <button
                    type="button"
                    onClick={openCreateModal}
                    className="inline-flex items-center cursor-pointer justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-blue-700"
                >
                    <Plus size={17} />
                    Add Client
                </button>

            </div>

            {/* CLIENT TABLE */}

            {loading ? (
                <div className="rounded-2xl border border-slate-100 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
                    <Loader2 size={22} className="mx-auto mb-2 animate-spin text-blue-600" />
                    Loading clients...
                </div>
            ) : tableData.length === 0 ? (
                <div className="rounded-2xl border border-slate-100 bg-white p-10 text-center shadow-sm">
                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                        <ContactRound size={23} />
                    </div>

                    <h3 className="mt-3 text-sm font-semibold text-slate-700">
                        No clients found
                    </h3>

                    <p className="mt-1 text-xs text-slate-500">
                        {search
                            ? "Try searching with a different keyword."
                            : "Add your first client to the address book."}
                    </p>

                    {!search && (
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="mt-4 inline-flex items-center gap-2 cursor-pointer rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                        >
                            <Plus size={16} />
                            Add Client
                        </button>
                    )}
                </div>
            ) : (
                <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                    <div className="overflow-x-auto">
                        <div className="inline-block min-w-full align-middle">
                            <CustomTable
                                columns={columns}
                                data={tableData}
                                footerLegend={[]}
                                currentPage={page}
                                totalPages={totalPages}
                                totalRecords={totalRecords}
                                rowsPerPage={rowsPerPage}
                                onPageChange={setPage}
                                onRowsPerPageChange={(newLimit) => {
                                    setRowsPerPage(newLimit);
                                    setPage(1);
                                }}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* ADD / EDIT MODAL */}

            <ClientAddressModal
                open={modalOpen}
                onClose={() => {
                    if (saving) return;
                    setModalOpen(false);
                    setSelectedClient(null);
                }}
                onSubmit={handleSaveClient}
                initialData={selectedClient}
                loading={saving}
            />

            {/* DELETE CONFIRMATION */}

            <ConfirmDeleteModal
                open={!!deleteClient}
                onClose={() => setDeleteClient(null)}
                title="Delete Client"
                message={`Are you sure you want to delete ${deleteClient?.name || "this client"}? This action cannot be undone.`}
                onConfirm={handleDeleteClient}
            />

        </div>
    );
};

export default ClientAddressBookPage;
