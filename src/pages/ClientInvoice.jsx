import React, { useState, useRef, useMemo, useEffect, useLayoutEffect } from 'react'
import jsPDF from 'jspdf'
import html2canvas from 'html2canvas'
import iArtLogo from "../assets/logoiart.svg";
import { saveAs } from "file-saver";
import { getClientInvoiceNumber, createClientInvoiceNumber } from "../api/authApi";
import { ChevronDown, Loader2, Search, X } from 'lucide-react'
import { getClientAddresses } from "../api/clientAddressBookApi";
/**
 * Client Invoice generator — fully client-side.
 *
 * Requires:  npm install jspdf html2canvas
 *
 * - Left: editable form (company, client, items, taxes, notes, bank details) — scrolls on its own.
 * - Right: live, paginated A4 preview, pinned in view and scaled to fit — never scrolls.
 * - "Generate PDF" captures each rendered preview page (at true A4 size, unscaled) with
 *   html2canvas and stitches them into a multi-page PDF with jsPDF — no server involved.
 *
 * NOTE on the "oklch" crash: html2canvas cannot parse modern CSS color functions like
 * oklch()/lab()/color-mix() — it only understands rgb()/rgba()/hex. Newer Tailwind
 * builds (v4) generate their palette using oklch() under the hood, so any Tailwind
 * color utility class (bg-cyan-700, text-gray-500, border-gray-200, etc.) that lands on
 * an element passed into html2canvas will throw "Attempting to parse an unsupported
 * color function oklch" the moment html2canvas tries to read its computed style.
 * The fix used below: the whole <InvoicePage> (the part that actually gets
 * rasterized into the PDF) is written with plain inline styles / hex colors only —
 * zero Tailwind classes — so html2canvas never encounters an oklch() value. The left-hand
 * editing form still uses Tailwind freely since it's never captured.
 */

// ---- constants -------------------------------------------------------

const A4_WIDTH = 794 // px @ 96dpi
const A4_HEIGHT = 1123
const ITEMS_PER_PAGE = 10

// Palette pulled from Sample_invoice.xlsx so the PDF matches the reference invoice.
const ACCENT = '#0C77F4' // header / brand blue used in the xlsx template
const ACCENT_DARK = '#1155CC' // "Balance Due" label blue
const TOTAL_BG = '#C9DAF8' // light blue fill behind the final total figure
const INK = '#333F4F' // body / label slate used throughout the xlsx
const INK_LIGHT = '#5B6472'
const BORDER = '#D7DEE8'

const uid = () => Math.random().toString(36).slice(2, 9)

// ---- currency config ----
const CURRENCIES = {
    INR: { code: 'INR', symbol: '₹', locale: 'en-IN', name: 'Rupees', sub: 'Paise' },
    USD: { code: 'USD', symbol: '$', locale: 'en-US', name: 'Dollars', sub: 'Cents' },
    EUR: { code: 'EUR', symbol: '€', locale: 'de-DE', name: 'Euros', sub: 'Cents' },
}

const money = (n, currency = 'INR') => {
    const cfg = CURRENCIES[currency] || CURRENCIES.INR
    return `${cfg.symbol}${(Number(n) || 0).toLocaleString(cfg.locale, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`
}

// ---- Western numbering (thousand / million / billion) for USD & EUR ----
const integerToWesternWords = (num) => {
    num = Math.floor(Math.abs(Number(num)) || 0)
    if (num === 0) return 'Zero'

    const billion = Math.floor(num / 1000000000)
    num %= 1000000000
    const million = Math.floor(num / 1000000)
    num %= 1000000
    const thousand = Math.floor(num / 1000)
    num %= 1000
    const hundred = num

    const parts = []
    if (billion) parts.push(`${threeDigitWords(billion)} Billion`)
    if (million) parts.push(`${threeDigitWords(million)} Million`)
    if (thousand) parts.push(`${threeDigitWords(thousand)} Thousand`)
    if (hundred) parts.push(threeDigitWords(hundred))

    return parts.join(' ')
}

const formatDate = (date) => {
    if (!date) return "";

    return new Date(date).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};

// ---- amount-in-words (Indian numbering: crore / lakh / thousand) -----

const WORD_ONES = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
]
const WORD_TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

const twoDigitWords = (n) => {
    if (n < 20) return WORD_ONES[n]
    const tens = Math.floor(n / 10)
    const ones = n % 10
    return `${WORD_TENS[tens]}${ones ? ' ' + WORD_ONES[ones] : ''}`
}

const threeDigitWords = (n) => {
    const hundred = Math.floor(n / 100)
    const rest = n % 100
    let str = ''
    if (hundred) str += `${WORD_ONES[hundred]} Hundred`
    if (rest) str += `${str ? ' ' : ''}${twoDigitWords(rest)}`
    return str
}

// Converts a non-negative integer into Indian-numbering words (Crore / Lakh / Thousand / Hundred).
const integerToIndianWords = (num) => {
    num = Math.floor(Math.abs(Number(num)) || 0)
    if (num === 0) return 'Zero'

    const crore = Math.floor(num / 10000000)
    num %= 10000000
    const lakh = Math.floor(num / 100000)
    num %= 100000
    const thousand = Math.floor(num / 1000)
    num %= 1000
    const hundred = num

    const parts = []
    if (crore) parts.push(`${threeDigitWords(crore)} Crore`)
    if (lakh) parts.push(`${twoDigitWords(lakh)} Lakh`)
    if (thousand) parts.push(`${twoDigitWords(thousand)} Thousand`)
    if (hundred) parts.push(threeDigitWords(hundred))

    return parts.join(' ')
}

// e.g. amountInWords(3555548.94) -> "Rupees Thirty-Five Lakh Fifty-Five Thousand Five
// Hundred Forty-Eight and Ninety-Four Paise Only"
const amountInWords = (amount, currency = 'INR') => {
    const cfg = CURRENCIES[currency] || CURRENCIES.INR
    const value = Number(amount) || 0
    const whole = Math.floor(value)
    const fraction = Math.round((value - whole) * 100)

    const toWords = currency === 'INR' ? integerToIndianWords : integerToWesternWords

    let words = `${toWords(whole)}`
    if (fraction > 0) words += ` and ${toWords(fraction)} ${cfg.sub}`
    return `${words} Only`
}

// ---- small form primitives -------------------------------------------

const Section = ({ title, children, action }) => (
    <div className="bg-white rounded-xl border border-gray-200 p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">{title}</h2>
            {action}
        </div>
        {children}
    </div>
)

const Field = ({ label, className = '', ...props }) => (
    <label className={`block ${className}`}>
        {label && <span className="block text-xs font-medium text-gray-500 mb-1">{label}</span>}
        <input
            {...props}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-cyan-600/40 focus:border-cyan-600"
        />
    </label>
)

const TextArea = ({ label, className = '', ...props }) => (
    <label className={`block ${className}`}>
        {label && <span className="block text-xs font-medium text-gray-500 mb-1">{label}</span>}
        <textarea
            {...props}
            className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-cyan-600/40 focus:border-cyan-600 resize-none"
        />
    </label>
)

const IconBtn = ({ onClick, title, danger, children }) => (
    <button
        type="button"
        onClick={onClick}
        title={title}
        className={`shrink-0 w-8 h-8 flex items-center justify-center rounded-lg border text-sm font-medium transition-colors ${danger
            ? 'border-red-200 text-red-500 hover:bg-red-50'
            : 'border-cyan-200 text-cyan-700 hover:bg-cyan-50'
            }`}
    >
        {children}
    </button>
)

// Tracks an element's content-box width so the preview can scale to fit it.
const useContainerWidth = () => {
    const ref = useRef(null)
    const [width, setWidth] = useState(0)

    useLayoutEffect(() => {
        if (!ref.current) return
        const el = ref.current
        const update = () => setWidth(el.clientWidth)
        update()
        const observer = new ResizeObserver(update)
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    return [ref, width]
}

// Dropdown that loads the client address book only when it is opened.
const ClientPicker = ({ onSelect }) => {
    const [open, setOpen] = useState(false)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [options, setOptions] = useState([])
    const [query, setQuery] = useState('')
    const [selectedLabel, setSelectedLabel] = useState('')

    const wrapperRef = useRef(null)
    const requestRef = useRef(0)

    const loadClients = async (search) => {
        const requestId = ++requestRef.current
        setLoading(true)
        setError('')

        try {
            const response = await getClientAddresses({ page: 1, limit: 50, search })
            if (requestId !== requestRef.current) return

            if (!response?.success) {
                throw new Error(response?.message || 'Failed to load clients')
            }

            setOptions(response?.data?.clients || response?.clients || [])
        } catch (err) {
            if (requestId !== requestRef.current) return
            setOptions([])
            setError(
                err?.response?.data?.message ||
                err.message ||
                'Could not load the address book.'
            )
        } finally {
            if (requestId === requestRef.current) setLoading(false)
        }
    }

    // Runs only while the dropdown is open: once on open, then on (debounced) search typing.
    useEffect(() => {
        if (!open) return undefined

        const timer = setTimeout(() => loadClients(query.trim()), query ? 350 : 0)
        return () => clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, query])

    // Close when clicking outside
    useEffect(() => {
        if (!open) return undefined

        const handleOutside = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setOpen(false)
                setQuery('')
            }
        }

        document.addEventListener('mousedown', handleOutside)
        return () => document.removeEventListener('mousedown', handleOutside)
    }, [open])

    const toggle = () => {
        if (open) setQuery('')
        setOpen((prev) => !prev)
    }

    const choose = (c) => {
        onSelect(c)
        setSelectedLabel(c.company ? `${c.name} — ${c.company}` : c.name)
        setOpen(false)
        setQuery('')
    }

    return (
        <div ref={wrapperRef} className="relative">
            <span className="block text-xs font-medium text-gray-500 dark:text-zinc-400 mb-1">
                Select from address book
            </span>

            <button
                type="button"
                onClick={toggle}
                className="flex w-full items-center justify-between rounded-lg border border-gray-300 bg-white px-3 py-2 text-left text-sm focus:outline-none focus:ring-2 focus:ring-cyan-600/40 focus:border-cyan-600 dark:border-[#33333a] dark:bg-[#131316] dark:text-zinc-100"
            >
                <span className={selectedLabel ? 'text-gray-800 dark:text-zinc-100' : 'text-gray-400 dark:text-zinc-500'}>
                    {selectedLabel || 'Choose a saved client'}
                </span>
                <ChevronDown size={16} className="text-gray-400 dark:text-zinc-400" />
            </button>

            {open && (
                <div className="absolute z-30 mt-1 w-full rounded-lg border border-gray-200 bg-white shadow-lg dark:border-[#33333a] dark:bg-[#131316]">
                    <div className="relative border-b border-gray-100 p-2 dark:border-[#33333a]">
                        <Search size={15} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500" />
                        <input
                            autoFocus
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search name, company, email, phone..."
                            className="w-full rounded-md border border-gray-200 py-1.5 pl-8 pr-8 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-cyan-600/40 focus:border-cyan-600 dark:border-[#33333a] dark:bg-[#1e1e23] dark:text-zinc-100 dark:placeholder:text-zinc-500"
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:text-zinc-400 dark:hover:text-zinc-200"
                                aria-label="Clear search"
                            >
                                <X size={14} />
                            </button>
                        )}
                    </div>

                    <div className="max-h-64 overflow-y-auto">
                        {loading ? (
                            <div className="flex items-center justify-center gap-2 px-3 py-4 text-sm text-gray-500 dark:text-zinc-400">
                                <Loader2 size={16} className="animate-spin" /> Loading clients...
                            </div>
                        ) : error ? (
                            <div className="px-3 py-4 text-sm text-red-600 dark:text-red-400">
                                {error}
                                <button
                                    type="button"
                                    onClick={() => loadClients(query.trim())}
                                    className="ml-2 font-medium text-cyan-700 hover:underline dark:text-sky-300"
                                >
                                    Retry
                                </button>
                            </div>
                        ) : options.length === 0 ? (
                            <p className="px-3 py-4 text-sm text-gray-500 dark:text-zinc-400">
                                {query ? 'No matching clients.' : 'No clients in the address book.'}
                            </p>
                        ) : (
                            options.map((c) => (
                                <button
                                    key={c._id}
                                    type="button"
                                    onClick={() => choose(c)}
                                    className="block w-full border-b border-gray-50 px-3 py-2 text-left hover:bg-cyan-50 last:border-b-0 dark:border-[#33333a] dark:hover:bg-[#1e1e23]"
                                >
                                    <span className="block text-sm font-medium text-gray-800 dark:text-zinc-100">{c.name}</span>
                                    <span className="block truncate text-xs text-gray-500 dark:text-zinc-400">
                                        {[c.company, c.email, c.phone].filter(Boolean).join(' · ')}
                                    </span>
                                </button>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    )
}

// ---- main component ----------------------------------------------------

export const ClientInvoice = () => {
    const [currency, setCurrency] = useState('INR')

    const [company, setCompany] = useState({
        name: 'iART Technologies Pvt. Ltd.',
        // address:
        //     'Second Floor, Model Town Market, SCO - 13, Sector 126, Greater Mohali, Model Town, Sahibzada Ajit Singh Nagar, Punjab 140301',
        address: 'Floor No. 1, Shop No. 21, Gurunanak Market,Dhand Road, Kaithal – 136027, Haryana, India',
        state: 'Haryana',
        code: '06',
        phone: '+91-9914851312',
        email: 'contact@iarttechnologies.com',
        gstin: '06AAICI8175R1ZN',
        cin: 'U62010HR2026PTC144294',
    })

    const [client, setClient] = useState({
        name: '',
        company: '',
        address: '',
        phone: '',
        email: '',
        gstin: '',
    })

    const [meta, setMeta] = useState({
        invoiceType: "INT",
        serviceType: "",
        includeMonthYear: false,
        includeSerial: true,
        serial: "",
        date: new Date().toISOString().slice(0, 10),
        dueDate: "",
    });

    const [items, setItems] = useState([{ id: uid(), description: '', hsn: 998314, qty: 1, rate: 0 }])

    // Flexible tax rows — add/remove freely, each with its own default % that can be edited.
    const [taxes, setTaxes] = useState([
        { id: uid(), label: 'CGST', rate: 9 },
        { id: uid(), label: 'SGST', rate: 9 },
    ])

    const [discount, setDiscount] = useState(0) // percentage, applied before tax
    const [notes, setNotes] = useState('Please mention the Invoice Number in the payment reference while making the transfer.')
    const [bank, setBank] = useState({
        paymentMode: "Bank Transfer (NEFT/RTGS/IMPS)",
        bankName: "Canara Bank",
        accountName: "iART Technologies Pvt. Ltd.",
        accountNumber: "120040025110",
        address: "Kaithal, Haryana, INDIA",
        swiftCode: "CNRBINBBBFD",
        ifsc: "CNRB0018278",
        paymentDue: "Within 15 days from the invoice date.",
    });

    // Digital signature — stored as a data URL so it can be embedded directly (no network
    // fetch, no CORS issues) both in the on-screen preview and in the html2canvas capture.
    const [signature, setSignature] = useState(null)

    // Freeform extra rows for the "Invoice Details" box (beyond Invoice No. / Date / Due
    // Date) — same add/remove pattern as the Items and Taxes sections below.
    const [extraDetails, setExtraDetails] = useState([])

    const [generating, setGenerating] = useState(false);
    const [fetchingInvoiceNumber, setFetchingInvoiceNumber] = useState(false);
    const [invoiceCreated, setInvoiceCreated] = useState(false);

    const previewRef = useRef(null)
    const [previewContainerRef, previewContainerWidth] = useContainerWidth()

    // Scale the true-size A4 pages down so the whole page width fits its column, with no scrollbar.
    const scale = previewContainerWidth > 0 ? Math.min(1, previewContainerWidth / A4_WIDTH) : 1

    // ---- address book autofill ----
    const handleSelectClient = (c) => {
        setClient({
            name: c.name || '',
            company: c.company || '',
            address: c.address || '',
            phone: c.phone || '',
            email: c.email || '',
            gstin: '', // address book has no GSTIN, so clear any previous client's value
        })
    }

    // ---- generate invoice number ----
    const generateInvoiceNumber = ({
        invoiceType,
        serviceType,
        date,
        serial,
        includeMonthYear,
        includeSerial,
    }) => {
        const parts = ["IART", invoiceType];

        if (serviceType) {
            parts.push(serviceType);
        }

        if (includeMonthYear && date) {
            const invoiceDate = new Date(`${date}T00:00:00`);
            const month = String(invoiceDate.getMonth() + 1).padStart(2, "0");
            const year = String(invoiceDate.getFullYear()).slice(-2);

            parts.push(`${month}${year}`);
        }

        if (includeSerial && serial) {
            parts.push(serial);
        }

        return parts.join("-");
    };

    const invoiceNumber = useMemo(
        () =>
            generateInvoiceNumber({
                invoiceType: meta.invoiceType,
                serviceType: meta.serviceType,
                date: meta.date,
                serial: meta.serial,
                includeMonthYear: meta.includeMonthYear,
                includeSerial: meta.includeSerial,
            }),
        [
            meta.invoiceType,
            meta.serviceType,
            meta.date,
            meta.serial,
            meta.includeMonthYear,
            meta.includeSerial,
        ],
    );

    const handleFetchInvoiceNumber = async () => {
        if (!meta.includeSerial) return;

        setFetchingInvoiceNumber(true);

        try {
            const response = await getClientInvoiceNumber();

            const nextSerial = response?.data?.serial;

            if (nextSerial === undefined || nextSerial === null || nextSerial === "") {
                throw new Error("The server did not return a serial number.");
            }

            setMeta((prev) => ({
                ...prev,
                serial: String(nextSerial),
            }));

            setInvoiceCreated(false);
        } catch (err) {
            console.error("Failed to fetch next client invoice number:", err);
            alert(
                err?.response?.data?.message ||
                err.message ||
                "Could not fetch the next invoice number.",
            );
        } finally {
            setFetchingInvoiceNumber(false);
        }
    };

    const formatDate = (date) => {
        if (!date) return "";

        return new Date(date).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    // ---- item handlers ----
    const updateItem = (id, field, value) =>
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)))
    const addItem = () => setItems((prev) => [...prev, { id: uid(), description: '', hsn: 998314, qty: 1, rate: 0 }])
    const removeItem = (id) => setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.id !== id) : prev))

    // ---- tax handlers ----
    const updateTax = (id, field, value) =>
        setTaxes((prev) => prev.map((t) => (t.id === id ? { ...t, [field]: value } : t)))
    const addTax = () => setTaxes((prev) => [...prev, { id: uid(), label: 'Tax', rate: 0 }])
    const removeTax = (id) => setTaxes((prev) => prev.filter((t) => t.id !== id))

    // ---- signature handlers ----
    const handleSignatureUpload = (e) => {
        const file = e.target.files?.[0]
        if (!file) return
        if (!file.type.startsWith('image/')) {
            alert('Please upload an image file (PNG, JPG, etc.) for the signature.')
            return
        }
        const reader = new FileReader()
        reader.onload = () => setSignature(reader.result) // data URL
        reader.readAsDataURL(file)
    }
    const removeSignature = () => setSignature(null)

    // ---- extra invoice-detail row handlers (mirrors items/taxes pattern) ----
    const updateDetail = (id, field, value) =>
        setExtraDetails((prev) => prev.map((d) => (d.id === id ? { ...d, [field]: value } : d)))
    const addDetail = () => setExtraDetails((prev) => [...prev, { id: uid(), label: '', value: '' }])
    const removeDetail = (id) => setExtraDetails((prev) => prev.filter((d) => d.id !== id))

    // ---- computed totals ----
    const subtotal = useMemo(
        () => items.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.rate) || 0), 0),
        [items]
    )
    const discountAmount = useMemo(() => (subtotal * (Number(discount) || 0)) / 100, [subtotal, discount])
    const taxableAmount = subtotal - discountAmount
    const taxLines = useMemo(
        () => taxes.map((t) => ({ ...t, amount: (taxableAmount * (Number(t.rate) || 0)) / 100 })),
        [taxes, taxableAmount]
    )
    const totalTax = taxLines.reduce((s, t) => s + t.amount, 0)
    const grandTotal = taxableAmount + totalTax

    // ---- pagination for preview + PDF ----
    const pages = useMemo(() => {
        const chunks = []
        for (let i = 0; i < items.length; i += ITEMS_PER_PAGE) chunks.push(items.slice(i, i + ITEMS_PER_PAGE))
        if (chunks.length === 0) chunks.push([])
        return chunks
    }, [items])

    const handleGeneratePDF = async () => {
        if (!previewRef.current) return;

        setGenerating(true);

        try {
            if (meta.includeSerial) {
                if (!meta.serial.trim()) {
                    throw new Error("Please enter a serial number or fetch the next serial.");
                }

                if (!invoiceCreated) {
                    const response = await createClientInvoiceNumber({
                        type: meta.invoiceType,
                        service: meta.serviceType,
                        serial: meta.serial.trim(),
                        invoiceDate: meta.date,
                        invoiceDueDate: meta.dueDate || null,
                        includeMonthYear: meta.includeMonthYear,
                        includeSerial: meta.includeSerial,
                    });

                    if (!response?.success) {
                        throw new Error(response?.message || "Could not create the client invoice.");
                    }

                    setInvoiceCreated(true);
                }
            }

            const container =
                previewRef.current.closest("[data-invoice-pages]") ||
                previewRef.current.parentElement.parentElement;

            const pageNodes = container.querySelectorAll(".invoice-page");

            if (!pageNodes.length) {
                throw new Error("No invoice pages were found to generate.");
            }

            const pdf = new jsPDF({
                unit: "px",
                format: [A4_WIDTH, A4_HEIGHT],
                orientation: "portrait",
            });

            for (let i = 0; i < pageNodes.length; i++) {
                const canvas = await html2canvas(pageNodes[i], {
                    scale: 2,
                    useCORS: true,
                    backgroundColor: "#ffffff",
                    scrollX: 0,
                    scrollY: 0,
                    width: A4_WIDTH,
                    height: A4_HEIGHT,
                    windowWidth: A4_WIDTH,
                    windowHeight: A4_HEIGHT,
                });

                const imgData = canvas.toDataURL("image/png");

                if (i > 0) {
                    pdf.addPage([A4_WIDTH, A4_HEIGHT], "portrait");
                }

                pdf.addImage(
                    imgData,
                    "PNG",
                    0,
                    0,
                    A4_WIDTH,
                    A4_HEIGHT
                );
            }

            pdf.save(`Invoice-${invoiceNumber}.pdf`);
        } catch (err) {
            console.error("PDF generation failed:", err);

            alert(
                err?.response?.data?.message ||
                err.message ||
                "Could not generate the PDF. Please try again."
            );
        } finally {
            setGenerating(false);
        }
    };

    const handleGenerateWord = () => {
        if (!previewRef.current) return;

        // Clone so we don't modify the live preview
        const clone = previewRef.current.cloneNode(true);

        // Remove scaling
        clone.style.transform = "none";
        clone.style.width = `${A4_WIDTH}px`;
        clone.style.height = "auto";

        // Make images absolute so Word can display them
        clone.querySelectorAll("img").forEach((img) => {
            if (!img.src.startsWith("data:")) {
                img.setAttribute("src", img.src);
            }
        });

        const html = `
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">

<style>

@page{
    size:A4;
    margin:20mm;
}

body{
    font-family:Arial,sans-serif;
    background:#fff;
    margin:0;
    padding:0;
}

.invoice-page{
    width:100%;
    page-break-after:always;
}

table{
    width:100%;
    border-collapse:collapse;
}

th,td{
    border:1px solid #d7dee8;
    padding:6px;
}

img{
    max-width:100%;
}

</style>

</head>

<body>

${clone.outerHTML}

</body>
</html>
`;

        const blob = new Blob(["\ufeff", html], {
            type: "application/msword",
        });

        saveAs(blob, `Invoice-${invoiceNumber}.doc`);
    };

    return (
        <div className="space-y-6 bg-[#F3F8FB] max-w-full overflow-x-hidden">
            <div className="flex items-center justify-between flex-wrap gap-3">
                <h1 className="text-xl sm:text-2xl font-semibold text-gray-800">Client Invoice</h1>
                <div className="flex gap-3">
                    <button
                        type="button"
                        onClick={handleGenerateWord}
                        className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white"
                    >
                        Generate Word
                    </button>
                    <button
                        type="button"
                        onClick={handleGeneratePDF}
                        disabled={generating || fetchingInvoiceNumber}
                        className="inline-flex items-center gap-2 rounded-lg bg-cyan-700 px-4 py-2.5 text-sm font-medium text-white shadow-sm hover:bg-cyan-800 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                    >
                        {generating ? 'Generating…' : 'Generate PDF'}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,700px)_1fr] gap-6 items-start">
                {/* ============================ FORM (scrolls) ============================ */}
                <div className="space-y-5 xl:max-h-[calc(100vh-140px)] xl:overflow-y-auto xl:pr-2 xl:-mr-2">
                    {/* <Section title="From">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <Field
                                label="Company name"
                                className="sm:col-span-2"
                                value={company.name}
                                onChange={(e) => setCompany({ ...company, name: e.target.value })}
                            />
                            <Field
                                label="Address"
                                className="sm:col-span-2"
                                value={company.address}
                                onChange={(e) => setCompany({ ...company, address: e.target.value })}
                            />
                            <Field
                                label="State"
                                value={company.state}
                                onChange={(e) => setCompany({ ...company, state: e.target.value })}
                            />
                            <Field
                                label="Code"
                                value={company.code}
                                onChange={(e) => setCompany({ ...company, code: e.target.value })}
                            />
                            <Field
                                label="Phone"
                                value={company.phone}
                                onChange={(e) => setCompany({ ...company, phone: e.target.value })}
                            />
                            <Field
                                label="Email"
                                value={company.email}
                                onChange={(e) => setCompany({ ...company, email: e.target.value })}
                            />
                            <Field
                                label="CIN"
                                // className="sm:col-span-2"
                                value={company.cin}
                                onChange={(e) => setCompany({ ...company, cin: e.target.value })}
                            />
                            <Field
                                label="GSTIN"
                                // className="sm:col-span-2"
                                value={company.gstin}
                                onChange={(e) => setCompany({ ...company, gstin: e.target.value })}
                            />
                        </div>
                    </Section> */}

                    <Section title="Bill To">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="sm:col-span-2">
                                <ClientPicker onSelect={handleSelectClient} />
                            </div>
                            <Field
                                label="Client name"
                                value={client.name}
                                onChange={(e) => setClient({ ...client, name: e.target.value })}
                            />
                            <Field
                                label="Client company"
                                value={client.company}
                                onChange={(e) => setClient({ ...client, company: e.target.value })}
                            />
                            <Field
                                label="Address"
                                className="sm:col-span-2"
                                value={client.address}
                                onChange={(e) => setClient({ ...client, address: e.target.value })}
                            />
                            <Field
                                label="Phone"
                                value={client.phone}
                                onChange={(e) => setClient({ ...client, phone: e.target.value })}
                            />
                            <Field
                                label="Email"
                                value={client.email}
                                onChange={(e) => setClient({ ...client, email: e.target.value })}
                            />
                            <Field
                                label="GSTIN"
                                className="sm:col-span-2"
                                value={client.gstin}
                                onChange={(e) => setClient({ ...client, gstin: e.target.value })}
                            />
                        </div>
                    </Section>

                    <Section title="Invoice details">
                        <div className="grid grid-cols-1 sm:grid-cols-1 gap-3">

                            {/* Optional invoice number segments */}
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {/* Month / Year option */}
                                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 p-3">
                                    <input
                                        type="checkbox"
                                        checked={meta.includeMonthYear}
                                        onChange={(e) => {
                                            setMeta((prev) => ({
                                                ...prev,
                                                includeMonthYear: e.target.checked,
                                            }));

                                            setInvoiceCreated(false);
                                        }}
                                        className="mt-0.5 h-4 w-4 accent-cyan-600"
                                    />

                                    <span>
                                        <span className="block text-sm font-medium text-gray-800">
                                            Include Month/Year
                                        </span>
                                        <span className="mt-0.5 block text-xs text-gray-500">
                                            Adds the date segment, e.g. 1026
                                        </span>
                                    </span>
                                </label>

                                {/* Serial option */}
                                <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-gray-200 p-3">
                                    <input
                                        type="checkbox"
                                        checked={meta.includeSerial}
                                        onChange={(e) => {
                                            const includeSerial = e.target.checked;

                                            setMeta((prev) => ({
                                                ...prev,
                                                includeSerial,
                                                serial: includeSerial ? prev.serial : "",
                                            }));

                                            setInvoiceCreated(false);
                                        }}
                                        className="mt-0.5 h-4 w-4 accent-cyan-600"
                                    />

                                    <span>
                                        <span className="block text-sm font-medium text-gray-800">
                                            Include Serial
                                        </span>
                                        <span className="mt-0.5 block text-xs text-gray-500">
                                            Adds the invoice's serial number
                                        </span>
                                    </span>
                                </label>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                {/* Invoice Type */}
                                <label>
                                    <span className="block text-xs font-medium text-gray-500 mb-1">
                                        Invoice Type
                                    </span>

                                    <select
                                        value={meta.invoiceType}
                                        onChange={(e) => {
                                            const invoiceType = e.target.value;

                                            setMeta((prev) => ({
                                                ...prev,
                                                invoiceType,
                                            }));

                                            setInvoiceCreated(false);
                                        }}
                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-cyan-600/40 focus:border-cyan-600"
                                    >
                                        <option value="INT">
                                            INT - International Invoice
                                        </option>

                                        <option value="DOM">
                                            DOM - Domestic Invoice
                                        </option>
                                    </select>
                                </label>

                                {/* Service Type */}
                                <label className="block">
                                    <span className="mb-1 block text-xs font-medium text-gray-500">
                                        Service
                                    </span>

                                    <select
                                        value={meta.serviceType}
                                        onChange={(e) => {
                                            const serviceType = e.target.value;

                                            setMeta((prev) => ({
                                                ...prev,
                                                serviceType,

                                            }));

                                            setInvoiceCreated(false);
                                        }}
                                        className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/40"
                                    >
                                        <option value="">None</option>
                                        <option value="CS">CS - Consultancy Services</option>
                                        <option value="DS">DS - DigiShop</option>
                                    </select>
                                </label>

                                {/* Serial + Get Next Number */}
                                {meta.includeSerial && (
                                    <div className="min-w-0">
                                        <label className="mb-1 block text-xs font-medium text-gray-500">
                                            Serial
                                        </label>

                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            value={meta.serial}
                                            onChange={(e) => {
                                                const serial = e.target.value.replace(/\D/g, "");

                                                setMeta((prev) => ({
                                                    ...prev,
                                                    serial,
                                                }));

                                                setInvoiceCreated(false);
                                            }}
                                            placeholder="001"
                                            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:border-cyan-600 focus:outline-none focus:ring-2 focus:ring-cyan-600/40"
                                        />

                                        <button
                                            type="button"
                                            onClick={handleFetchInvoiceNumber}
                                            disabled={fetchingInvoiceNumber}
                                            className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-cyan-600 bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            {fetchingInvoiceNumber ? "Loading..." : "↻ Next Serial"}
                                        </button>
                                    </div>
                                )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">

                                {/* Invoice Number */}
                                {/* <div className="grid grid-cols-2 gap-3"> */}

                                <Field
                                    label="Invoice Number Preview"
                                    value={invoiceNumber}
                                    readOnly
                                />

                                {/* </div> */}

                                {/* Invoice Date */}
                                <Field
                                    label="Date"
                                    type="date"
                                    value={(meta.date)}
                                    onChange={(e) => {
                                        setMeta({
                                            ...meta,
                                            date: e.target.value,
                                        });
                                        setInvoiceCreated(false);
                                    }}
                                />

                                {/* Due Date */}
                                <Field
                                    label="Due Date"
                                    type="date"
                                    value={(meta.dueDate)}
                                    onChange={(e) => {
                                        setMeta({
                                            ...meta,
                                            dueDate: e.target.value,
                                        });
                                        setInvoiceCreated(false);
                                    }}
                                />
                            </div>

                            <label>
                                <span className="block text-xs font-medium text-gray-500 mb-1">
                                    Currency
                                </span>
                                <select
                                    value={currency}
                                    onChange={(e) => setCurrency(e.target.value)}
                                    className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none focus:ring-2 focus:ring-cyan-600/40 focus:border-cyan-600"
                                >
                                    <option value="INR">₹ INR - Indian Rupee</option>
                                    <option value="USD">$ USD - US Dollar</option>
                                    <option value="EUR">€ EUR - Euro</option>
                                </select>
                            </label>

                            {/* Additional freeform rows shown in the "Invoice Details" box on the
                                preview — add/remove works the same way as the Items section below. */}
                            <div className="pt-2 border-t border-gray-100 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-medium text-gray-500">Additional details</span>
                                    <button
                                        type="button"
                                        onClick={addDetail}
                                        className="text-xs font-medium text-cyan-700 hover:text-cyan-800"
                                    >
                                        + Add detail
                                    </button>
                                </div>
                                {extraDetails.map((d) => (
                                    <div key={d.id} className="flex gap-2 items-start">
                                        <Field
                                            className="flex-1"
                                            placeholder="Label (e.g. PO Number)"
                                            value={d.label}
                                            onChange={(e) => updateDetail(d.id, 'label', e.target.value)}
                                        />
                                        <Field
                                            className="flex-1"
                                            placeholder="Value"
                                            value={d.value}
                                            onChange={(e) => updateDetail(d.id, 'value', e.target.value)}
                                        />
                                        <IconBtn danger title="Remove detail" onClick={() => removeDetail(d.id)}>
                                            ✕
                                        </IconBtn>
                                    </div>
                                ))}
                                {extraDetails.length === 0 && (
                                    <p className="text-xs text-gray-400">
                                        Add extra rows to the Invoice Details box — e.g. PO Number, Project, Reference.
                                    </p>
                                )}
                            </div>
                        </div>
                    </Section>

                    <Section title="Signature">
                        <div className="space-y-2">
                            <label className="block text-xs font-medium text-gray-500 mb-1">
                                Upload digital signature
                            </label>
                            <input
                                type="file"
                                accept="image/*"
                                onChange={handleSignatureUpload}
                                className="block w-full text-sm text-gray-600 file:mr-3 file:rounded-lg file:border file:border-cyan-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-cyan-700 hover:file:bg-cyan-50"
                            />
                            <p className="text-xs text-gray-400">
                                Appears above "Authorised Signatory" on the last page of the invoice.
                            </p>
                            {signature && (
                                <div className="flex items-center gap-3 mt-2">
                                    <img
                                        src={signature}
                                        alt="Signature preview"
                                        className="h-14 object-contain border border-gray-200 rounded-lg p-1 bg-white"
                                    />
                                    <button
                                        type="button"
                                        onClick={removeSignature}
                                        className="text-xs font-medium text-red-500 hover:text-red-600"
                                    >
                                        Remove signature
                                    </button>
                                </div>
                            )}
                        </div>
                    </Section>

                    <Section
                        title="Items"
                        action={
                            <button
                                type="button"
                                onClick={addItem}
                                className="text-xs font-medium text-cyan-700 hover:text-cyan-800"
                            >
                                + Add item
                            </button>
                        }
                    >
                        <div className="space-y-4">
                            {items.map((it) => (
                                <div
                                    key={it.id}
                                    className="space-y-3"
                                >
                                    {/* Description - Full Width */}
                                    <Field
                                        className="w-full"
                                        placeholder="Description"
                                        value={it.description}
                                        onChange={(e) =>
                                            updateItem(it.id, "description", e.target.value)
                                        }
                                    />

                                    <div className="w-40">
                                        <Field
                                            placeholder="HSN / SAC"
                                            value={it.hsn}
                                            onChange={(e) =>
                                                updateItem(it.id, "hsn", e.target.value)
                                            }
                                        />
                                    </div>

                                    {/* Qty & Rate - Second Row */}
                                    <div className="flex gap-2 items-end">
                                        <div className="w-24">
                                            <Field
                                                type="number"
                                                min="0"
                                                placeholder="Qty"
                                                value={it.qty}
                                                onChange={(e) =>
                                                    updateItem(it.id, "qty", e.target.value)
                                                }
                                            />
                                        </div>

                                        <div className="w-32">
                                            <Field
                                                type="number"
                                                min="0"
                                                placeholder="Rate"
                                                value={it.rate}
                                                onChange={(e) =>
                                                    updateItem(it.id, "rate", e.target.value)
                                                }
                                            />
                                        </div>

                                        <IconBtn
                                            danger
                                            title="Remove item"
                                            onClick={() => removeItem(it.id)}
                                        >
                                            ✕
                                        </IconBtn>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </Section>

                    <Section
                        title="Taxes"
                        action={
                            <button
                                type="button"
                                onClick={addTax}
                                className="text-xs font-medium text-cyan-700 hover:text-cyan-800"
                            >
                                + Add tax
                            </button>
                        }
                    >
                        <div className="space-y-2">
                            {taxes.map((t) => (
                                <div key={t.id} className="flex gap-2 items-start">
                                    <Field
                                        className="flex-1"
                                        placeholder="Label (e.g. CGST)"
                                        value={t.label}
                                        onChange={(e) => updateTax(t.id, 'label', e.target.value)}
                                    />
                                    <div className="relative w-24">
                                        <Field
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={t.rate}
                                            onChange={(e) => updateTax(t.id, 'rate', e.target.value)}
                                        />
                                        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">
                                            %
                                        </span>
                                    </div>
                                    <IconBtn danger title="Remove tax" onClick={() => removeTax(t.id)}>
                                        ✕
                                    </IconBtn>
                                </div>
                            ))}
                            {taxes.length === 0 && (
                                <p className="text-xs text-gray-400">No taxes added — invoice will show the subtotal as the total.</p>
                            )}
                        </div>

                        <div className="pt-2 border-t border-gray-100">
                            <div className="relative w-32">
                                <Field
                                    label="Discount"
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={discount}
                                    onChange={(e) => setDiscount(e.target.value)}
                                />
                                <span className="pointer-events-none absolute right-3 top-[30px] text-xs text-gray-400">%</span>
                            </div>
                        </div>
                    </Section>

                    {/* <Section title="Notes & payment">
                        <TextArea
                            label="Notes / terms"
                            rows={3}
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                            <Field
                                label="Payment Mode"
                                value={bank.paymentMode}
                                onChange={(e) => setBank({ ...bank, paymentMode: e.target.value })}
                            />
                            <Field
                                label="Bank name"
                                value={bank.bankName}
                                onChange={(e) => setBank({ ...bank, bankName: e.target.value })}
                            />
                            <Field
                                label="Account name"
                                value={bank.accountName}
                                onChange={(e) => setBank({ ...bank, accountName: e.target.value })}
                            />
                            <Field
                                label="Account number"
                                value={bank.accountNumber}
                                onChange={(e) => setBank({ ...bank, accountNumber: e.target.value })}
                            />
                            <Field
                                label="Address"
                                value={bank.address}
                                onChange={(e) =>
                                    setBank({ ...bank, address: e.target.value })
                                }
                            />
                            <Field
                                label="Swift Code"
                                value={bank.swiftCode}
                                onChange={(e) =>
                                    setBank({ ...bank, swiftCode: e.target.value })
                                }
                            />
                            <Field
                                label="IFSC"
                                value={bank.ifsc}
                                onChange={(e) => setBank({ ...bank, ifsc: e.target.value })}
                            />
                            <Field
                                label="Payment Due"
                                value={bank.paymentDue}
                                onChange={(e) =>
                                    setBank({ ...bank, paymentDue: e.target.value })
                                }
                            />
                        </div>
                    </Section> */}
                </div>

                {/* ============================ PREVIEW (pinned, scales to fit — never scrolls) ============================ */}
                <div ref={previewContainerRef} className="xl:sticky xl:top-6 w-full">
                    <div data-invoice-pages className="flex flex-col items-center gap-6">
                        {pages.map((pageItems, pageIndex) => (
                            // Outer box reserves the *scaled* footprint so pages stack without gaps/overlap.
                            <div
                                key={pageIndex}
                                style={{
                                    width: A4_WIDTH * scale,
                                    height: A4_HEIGHT * scale,
                                }}
                            >
                                <div
                                    ref={pageIndex === 0 ? previewRef : undefined}
                                    style={{
                                        width: A4_WIDTH,
                                        height: A4_HEIGHT,
                                        transform: `scale(${scale})`,
                                        transformOrigin: 'top left',
                                    }}
                                >
                                    <InvoicePage
                                        company={company}
                                        client={client}
                                        meta={meta}
                                        invoiceNumber={invoiceNumber}
                                        pageItems={pageItems}
                                        pageIndex={pageIndex}
                                        pageCount={pages.length}
                                        isLastPage={pageIndex === pages.length - 1}
                                        subtotal={subtotal}
                                        discount={discount}
                                        discountAmount={discountAmount}
                                        taxLines={taxLines}
                                        grandTotal={grandTotal}
                                        notes={notes}
                                        bank={bank}
                                        signature={signature}
                                        extraDetails={extraDetails}
                                        currency={currency}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    )
}

// ---- preview page (also what gets captured into the PDF) --------------
//
// Everything in here is styled with plain `style={{ ... }}` objects using hex/rgb
// colors only. Do NOT reintroduce Tailwind utility classes on elements inside this
// component — Tailwind's generated palette can resolve to oklch() colors, which
// html2canvas cannot parse and will throw on ("unsupported color function oklch").

const FONT_STACK = "'Roboto', 'Helvetica Neue', Arial, sans-serif"

const InvoicePage = ({
    company,
    client,
    meta,
    invoiceNumber,
    pageItems,
    pageIndex,
    pageCount,
    isLastPage,
    subtotal,
    discount,
    discountAmount,
    taxLines,
    grandTotal,
    notes,
    bank,
    signature,
    extraDetails,
    currency,
}) => {
    const startNumber = pageIndex * ITEMS_PER_PAGE

    return (
        <div
            className="invoice-page"
            style={{
                width: A4_WIDTH,
                height: A4_HEIGHT,
                padding: '40px 44px',
                background: '#ffffff',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                fontFamily: FONT_STACK,
                color: INK,
                boxSizing: 'border-box',
            }}
        >
            {/* header — full detail only on page 1 */}
            {pageIndex === 0 ? (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        paddingBottom: 20,
                        borderBottom: `2px solid ${ACCENT}`,
                    }}
                >
                    <div>
                        <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: ACCENT }}>
                            {company.name || 'Your Company'}
                        </h2>
                        {company.address && (
                            <p style={{ margin: '6px 0 0', fontSize: 9, color: INK_LIGHT, maxWidth: 230, lineHeight: 1.5 }}>
                                {company.address}
                            </p>
                        )}
                        {company.cin && (
                            <p style={{ margin: '4px 0 0', fontSize: 9, color: INK_LIGHT }}>CIN: {company.cin}</p>
                        )}
                        {company.gstin && (
                            <p style={{ margin: '4px 0 0', fontSize: 9, color: INK_LIGHT }}>GSTIN: {company.gstin}</p>
                        )}
                        {(company.state || company.code) && (
                            <p style={{ margin: '4px 0 0', fontSize: 9, color: INK_LIGHT }}>State Name: {company.state}, Code: {company.code}</p>
                        )}
                        {(company.phone || company.email) && (
                            <p style={{ margin: '4px 0 0', fontSize: 9, color: INK_LIGHT }}>
                                {[company.phone, company.email].filter(Boolean).join('  |  ')}
                            </p>
                        )}
                    </div>
                    <div
                        style={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "flex-end",
                            gap: 10,
                        }}
                    >
                        <img
                            src={iArtLogo}
                            alt="iART Technologies"
                            style={{
                                width: 150,
                                height: "auto",
                                objectFit: "contain",
                            }}
                        />
                    </div>
                </div>
            ) : (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        paddingBottom: 14,
                        borderBottom: `1px solid ${BORDER}`,
                    }}
                >
                    <h2 style={{ margin: 0, fontSize: 12, fontWeight: 600, color: INK_LIGHT }}>
                        Invoice {invoiceNumber} — {company.name}
                    </h2>
                    <span style={{ fontSize: 10, color: '#9AA4B2' }}>continued</span>
                </div>
            )}

            {/* bill-to / invoice-details boxes — page 1 only, styled like the xlsx template */}
            {pageIndex === 0 && (
                <div style={{ display: 'flex', gap: 16, marginTop: 20, marginBottom: 20 }}>
                    <div style={{ flex: 1, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 14px' }}>
                        <p
                            style={{
                                margin: '0 0 8px',
                                fontSize: 9.5,
                                fontWeight: 700,
                                color: ACCENT,
                                textTransform: 'uppercase',
                                letterSpacing: 0.5,
                            }}
                        >
                            Bill To
                        </p>
                        <p style={{ margin: 0, fontSize: 11, fontWeight: 600, color: INK }}>{client.name || 'Client name'}</p>
                        {client.company && <p style={{ margin: '2px 0 0', fontSize: 9.5, color: INK_LIGHT }}>{client.company}</p>}
                        {client.address && <p style={{ margin: '2px 0 0', fontSize: 9.5, color: INK_LIGHT }}>{client.address}</p>}
                        {(client.phone || client.email) && (
                            <p style={{ margin: '2px 0 0', fontSize: 9.5, color: INK_LIGHT }}>
                                {[client.phone, client.email].filter(Boolean).join('  |  ')}
                            </p>
                        )}
                        {client.gstin && <p style={{ margin: '2px 0 0', fontSize: 9.5, color: INK_LIGHT }}>GSTIN: {client.gstin}</p>}
                    </div>
                    <div style={{ flex: 1, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 14px' }}>
                        <p
                            style={{
                                margin: '0 0 8px',
                                fontSize: 9.5,
                                fontWeight: 700,
                                color: ACCENT,
                                textTransform: 'uppercase',
                                letterSpacing: 0.5,
                            }}
                        >
                            Invoice Details
                        </p>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, marginTop: 4 }}>
                            <span style={{ color: INK_LIGHT }}>Invoice No.</span>
                            <span style={{ color: INK, fontWeight: 600 }}>{invoiceNumber}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, marginTop: 4 }}>
                            <span style={{ color: INK_LIGHT }}>Invoice Date</span>
                            <span style={{ color: INK }}>{formatDate(meta.date)}</span>
                        </div>
                        {meta.dueDate && (
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, marginTop: 4 }}>
                                <span style={{ color: INK_LIGHT }}>Due Date</span>
                                <span style={{ color: INK }}>{formatDate(meta.dueDate)}</span>
                            </div>
                        )}
                        {extraDetails
                            && extraDetails
                                .filter((d) => d.label || d.value)
                                .map((d) => (
                                    <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, marginTop: 4 }}>
                                        <span style={{ color: INK_LIGHT }}>{d.label || 'Detail'}</span>
                                        <span style={{ color: INK }}>{d.value}</span>
                                    </div>
                                ))}
                    </div>
                </div>
            )}

            {/* items table */}
            <table style={{ width: '100%', fontSize: 10, borderCollapse: 'collapse', marginTop: pageIndex === 0 ? 0 : 16 }}>
                <thead>
                    <tr style={{ backgroundColor: ACCENT }}>
                        <th style={thStyle('40px', 'left')}></th>
                        <th style={thStyle('auto', 'left')}>Description</th>
                        <th style={thStyle('auto', 'center')}>HSN/SAC</th>
                        <th style={thStyle('56px', 'center')}>Qty</th>
                        <th style={thStyle('96px', 'center')}>Unit Price</th>
                        <th style={thStyle('112px', 'center')}>Total</th>
                    </tr>
                </thead>
                <tbody>
                    {pageItems.map((it, i) => (
                        <tr key={it.id} style={{ borderBottom: `1px solid ${BORDER}` }}>
                            <td style={tdStyle('left', INK_LIGHT)}>{startNumber + i + 1}</td>
                            <td style={tdStyle('left', INK)}>{it.description || '—'}</td>
                            <td style={tdStyle('center', INK)}>{Number(it.hsn) || 998314}</td>
                            <td style={tdStyle('center', INK)}>{Number(it.qty) || 0}</td>
                            <td style={tdStyle('center', INK)}>{money(it.rate, currency)}</td>
                            <td style={{ ...tdStyle('center', INK), fontWeight: 600 }}>
                                {money((Number(it.qty) || 0) * (Number(it.rate) || 0), currency)}
                            </td>
                        </tr>
                    ))}
                    {pageItems.length === 0 && (
                        <tr>
                            <td colSpan={5} style={{ padding: '24px 12px', textAlign: 'center', fontSize: 10, color: '#9AA4B2' }}>
                                No items added yet
                            </td>
                        </tr>
                    )}
                </tbody>
            </table>

            {/* totals + thank-you note — last page only, mirrors the xlsx SUBTOTAL/TAX/Balance Due block */}
            {isLastPage && (
                <>
                    <div style={{ marginTop: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <p style={{ margin: 0, fontSize: 11, fontStyle: 'italic', color: INK_LIGHT, maxWidth: 260 }}>
                            Thank you for your business!
                        </p>
                        <div style={{ width: 260 }}>
                            <TotalRow label="Subtotal" value={money(subtotal, currency)} />
                            {Number(discount) > 0 && (
                                <TotalRow label={`Discount (${discount}%)`} value={`-${money(discountAmount, currency)}`} />
                            )}
                            {taxLines.map((t) => (
                                <TotalRow key={t.id} label={`${t.label || 'Tax'} (${t.rate}%)`} value={money(t.amount, currency)} />
                            ))}
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    marginTop: 8,
                                    // paddingTop: 8,
                                    borderTop: `2px solid ${ACCENT}`,
                                    borderBottom: `2px solid ${ACCENT}`,
                                }}
                            >
                                <span style={{ fontSize: 12, fontWeight: 700, color: ACCENT_DARK }}>Balance Due</span>
                                <span
                                    style={{
                                        fontSize: 13,
                                        fontWeight: 700,
                                        color: ACCENT_DARK,
                                        padding: '4px 12px',
                                        borderRadius: 3,
                                    }}
                                >
                                    {money(grandTotal, currency)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Amount in words — its own callout box, full page width, echoing the
                        Bill To / Invoice Details box styling used elsewhere on the page. */}
                    <div
                        style={{
                            marginTop: 14,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            border: `1px solid ${BORDER}`,
                            borderRadius: 4,
                            padding: '10px 14px',
                        }}
                    >
                        <span
                            style={{
                                flexShrink: 0,
                                fontSize: 9.5,
                                fontWeight: 700,
                                color: ACCENT_DARK,
                                textTransform: 'uppercase',
                                letterSpacing: 0.5,
                            }}
                        >
                            Amount in Words
                        </span>
                        <span style={{ width: 1, alignSelf: 'stretch', backgroundColor: '#AFC6EE' }} />
                        <span style={{ fontSize: 10.5, color: INK, fontWeight: 600, lineHeight: 1.5 }}>
                            {amountInWords(grandTotal, currency)}
                        </span>
                    </div>
                </>
            )}


            {/* Terms & Instructions — last page only, mirrors the xlsx footer block */}
            {isLastPage && (notes || bank.bankName || bank.accountNumber) && (
                <div style={{ marginTop: 28, paddingTop: 14, borderTop: `1px solid ${BORDER}` }}>
                    {/* Signature */}
                    <div style={{ display: 'flex', gap: 16, marginTop: 20, marginBottom: 20 }}>
                        <div style={{ flex: 1, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 14px' }}>
                            <p
                                style={{
                                    margin: '0 0 8px',
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    color: ACCENT,
                                    // textTransform: 'uppercase',
                                    letterSpacing: 0.5,
                                }}
                            >
                                Customer's Seal and Signature
                            </p>
                        </div>
                        <div style={{ flex: 1, border: `1px solid ${BORDER}`, borderRadius: 4, padding: '10px 14px' }}>
                            <p
                                style={{
                                    margin: '0 0 8px',
                                    fontSize: 9.5,
                                    fontWeight: 700,
                                    color: ACCENT,
                                    // textTransform: 'uppercase',
                                    letterSpacing: 0.5,
                                    display: 'flex',
                                    justifyContent: 'end',
                                    alignItems: 'flex-end',
                                }}
                            >
                                for iART TECHNOLOGIES Pvt Ltd
                            </p>
                            {signature ? (
                                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                                    <img
                                        src={signature}
                                        alt="Authorised signature"
                                        style={{ height: 100, objectFit: 'contain', marginTop: 6 }}
                                    />
                                </div>
                            ) : (
                                <div style={{ height: 10, marginTop: 6 }} />
                            )}
                            <div style={{ display: 'flex', justifyContent: 'end', fontSize: 9.5, marginTop: signature ? 4 : 25 }}>
                                <span style={{ color: INK, fontWeight: 600 }}>Authorised Signatory</span>
                            </div>
                        </div>
                    </div>

                    <p
                        style={{
                            margin: '0 0 8px',
                            fontSize: 10,
                            fontWeight: 700,
                            color: ACCENT,
                            textTransform: 'uppercase',
                            letterSpacing: 0.5,
                        }}
                    >
                        Terms & Instructions
                    </p>
                    <div>
                        {(bank.bankName || bank.accountNumber) && (
                            <div style={{ flex: 1 }}>
                                <p style={{ margin: 0, fontSize: 9, lineHeight: 1.8 }}>
                                    <strong>Payment Mode:</strong> {bank.paymentMode}
                                </p>

                                <p style={{ margin: 0, fontSize: 9, lineHeight: 1.8 }}>
                                    <strong>Bank Name:</strong> {bank.bankName}
                                    {"  "}
                                    <strong>Account Name:</strong> {bank.accountName}
                                </p>

                                <p style={{ margin: 0, fontSize: 9, lineHeight: 1.8 }}>
                                    <strong>A/C :</strong> {bank.accountNumber}
                                    {" | "}
                                    <strong>Address:</strong> {bank.address}
                                    {" | "}
                                    <strong>Swift Code:</strong> {bank.swiftCode}
                                    {" | "}
                                    <strong>IFSC:</strong> {bank.ifsc}
                                </p>

                                <p style={{ margin: 0, fontSize: 9, lineHeight: 1.8 }}>
                                    <strong>Payment Due.</strong> {bank.paymentDue}
                                </p>
                            </div>
                        )}
                        {notes && (
                            <div style={{ flex: 1 }}>
                                <p style={{ margin: 0, fontSize: 9, lineHeight: 1.8 }}>
                                    <strong>Note:</strong>  {notes}
                                </p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* footer / page number */}
            <div
                style={{
                    marginTop: 'auto',
                    paddingTop: 16,
                    display: 'flex',
                    justifyContent: 'center',
                    alignItems: 'flex-end',
                }}
            >
                <span style={{ fontSize: 10, color: INK_LIGHT }}>
                    This is Computer Generated Invoice
                </span>
            </div>
        </div>
    )
}

// small style helpers for the items table (kept out of JSX for readability)
const thStyle = (width, align) => ({
    width,
    textAlign: align,
    color: '#ffffff',
    fontSize: 9.5,
    fontWeight: 700,
    padding: '8px 10px',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
})

const tdStyle = (align, color) => ({
    textAlign: align,
    color,
    padding: '7px 10px',
})

const TotalRow = ({ label, value }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontSize: 10.5 }}>
        <span style={{ color: INK_LIGHT }}>{label}</span>
        <span style={{ color: INK, fontWeight: 500 }}>{value}</span>
    </div>
)

export default ClientInvoice