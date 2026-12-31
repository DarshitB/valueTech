/**
 * Helper function to render HTML content from field values
 * Preserves HTML tags and converts line breaks to <br> tags
 * This is used by CE report template and its helper functions
 */
// Karla (OFL license, see src/fonts/Karla-OFL.txt), embedded so PDF needs no internet.
const KARLA_FONT_BASE64 = require("fs")
    .readFileSync(require("path").join(__dirname, "../../../../fonts/Karla-Variable.ttf"))
    .toString("base64");

const stackedSectionBlock = (label, valueHtml, textAttrs = "", headingClass = "") => `
        <tr class="stack-gap-row stack-block-start">
            <td colspan="6"></td>
        </tr>
        <tr class="stack-heading-row${headingClass ? " " + headingClass : ""}">
            <th colspan="6">${label || ""}</th>
        </tr>
        <tr class="stack-text-row">
            <td colspan="6"${textAttrs}>${valueHtml || ""}</td>
        </tr>`;

const renderFieldValue = (value) => {
    if (!value) return "";
    // Convert string to string if it's not already
    const strValue = String(value);
    // Replace \r\n and \n with <br> tags for proper line breaks
    return strValue
        .replace(/\r\n/g, "<br>")
        .replace(/\n/g, "<br>")
        .replace(/\r/g, "<br>");
};

const isNotApplicable = (value) =>
    typeof value === "string" && value.trim().toLowerCase() === "not applicable";

/**
 * Parse a date string (DD/MM/YYYY, YYYY-MM-DD, or similar) and return DD/MM/YYYY.
 * @param {string} str - Date string (e.g. "22/01/2027", "2027-01-22")
 * @returns {string|null} DD/MM/YYYY or null if unparseable
 */
function parseToDDMMYYYY(str) {
    if (!str || typeof str !== "string") return null;
    const trimmed = str.trim();
    if (!trimmed) return null;
    // YYYY-MM-DD first (4 digits at start - must be before DD-MM-YYYY)
    const iso = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) {
        return `${iso[3].padStart(2, "0")}/${iso[2].padStart(2, "0")}/${iso[1]}`;
    }
    // DD/MM/YYYY or DD-MM-YYYY (slash or dash)
    const dmy = trimmed.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
    if (dmy) {
        return `${dmy[1].padStart(2, "0")}/${dmy[2].padStart(2, "0")}/${dmy[3]}`;
    }
    // Fallback: Date parse for other formats
    const date = new Date(trimmed);
    if (!Number.isNaN(date.getTime())) {
        const d = String(date.getDate()).padStart(2, "0");
        const m = String(date.getMonth() + 1).padStart(2, "0");
        return `${d}/${m}/${date.getFullYear()}`;
    }
    return null;
}

/**
 * Parse DD/MM/YYYY string to a Date object (for date math).
 * @param {string} ddmmyyyy - e.g. "22/01/2027"
 * @returns {Date|null}
 */
function parseDDMMYYYYToDate(ddmmyyyy) {
    if (!ddmmyyyy || typeof ddmmyyyy !== "string") return null;
    const m = ddmmyyyy.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!m) return null;
    const day = parseInt(m[1], 10);
    const month = parseInt(m[2], 10) - 1; // 0-based
    const year = parseInt(m[3], 10);
    const date = new Date(year, month, day);
    if (Number.isNaN(date.getTime())) return null;
    return date;
}

/**
 * Format DD/MM/YYYY from a Date object.
 * @param {Date} date
 * @returns {string}
 */
function dateToDDMMYYYY(date) {
    if (!date || Number.isNaN(date.getTime())) return null;
    const d = String(date.getDate()).padStart(2, "0");
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
}

/**
 * Format period of insurance / insurance valid date as "From 00:00 Hrs of DD/MM/YYYY To 23:59 Hrs Midnight Of DD/MM/YYYY".
 * End date is taken from payload (last date if range, or the only date). Start date is always
 * computed as end date - 1 year + 1 day (insurance is 1 year).
 * Splits only on " - " (space-dash-space) so "17-01-2026" is kept as one date, not split.
 * @param {string} periodOfInsurance - e.g. "17-01-2026", "22/01/2027", "23/01/2026 - 22/01/2027"
 * @returns {string} Formatted string or "NOT AVAILABLE" if blank/invalid
 */
function formatPeriodOfInsurance(periodOfInsurance) {
    if (!periodOfInsurance || typeof periodOfInsurance !== "string") return "NOT AVAILABLE";
    const trimmed = periodOfInsurance.trim();
    // First try whole string as a single date (so "17-01-2026" or "17/01/2026" is used as end date)
    let toDateStr = parseToDDMMYYYY(trimmed);
    if (!toDateStr) {
        // Not a single date: split only by space-dash-space (date range), not every dash
        const parts = trimmed.split(/\s+-\s+/).map((p) => parseToDDMMYYYY(p.trim())).filter(Boolean);
        if (parts.length === 0) return "NOT AVAILABLE";
        toDateStr = parts[parts.length - 1];
    }
    const endDate = parseDDMMYYYYToDate(toDateStr);
    if (!endDate) return "NOT AVAILABLE";
    const startDate = new Date(endDate);
    startDate.setFullYear(startDate.getFullYear() - 1);
    startDate.setDate(startDate.getDate() + 1);
    const fromDateStr = dateToDDMMYYYY(startDate);
    if (!fromDateStr) return "NOT AVAILABLE";
    return `From 00:00 Hrs of ${fromDateStr} To 23:59 Hrs Midnight Of ${toDateStr}`;
}

/**
 * CE Report Template
 * This template generates HTML for Commercial Equipment reports
 *
 * @param {Object} formData - Form data for the report
 * @param {Object} extraData - Extra data (bank info, categories, etc.)
 * @param {string} bgImageBase64 - Background image as base64
 * @param {string|null} stampImageBase64 - Optional stamp overlay as base64
 * @returns {string} HTML content
 */
function generateCEReportHTML(formData, extraData, bgImageBase64, stampImageBase64, reportTypeSelection) {
    const registrationNo = formData.registration_no;
    const registrationDateRaw = formData.registration_date;
    const registeredLocation = formData.registered_location;
    const showRegistrationSection = ![
        registrationNo,
        registrationDateRaw,
        registeredLocation,
    ].some(isNotApplicable);
    const registrationDateDisplay =
        registrationDateRaw === "00-00-0000" ? "NA" : registrationDateRaw;

    return `
<!DOCTYPE html>
<html>
<head>
    <style>
        @font-face {
            font-family: 'Karla';
            src: url(data:font/ttf;base64,${KARLA_FONT_BASE64}) format('truetype');
            font-weight: 200 800;
            font-style: normal;
        }

         /* ============================================
           CONFIGURABLE BOTTOM SPACE - CHANGE HERE
           Same approach as top spacer (225px) - this repeats on every page
           ============================================ */
        :root {
            --bottom-space: 30px; /* Bottom space reserved - change this value to adjust */
        }
        
        @page {
            margin: 0px;
            size: 8.5in 14in;
            /* Initialize page counter - counter(page) is built-in */
        }
        
        body {
            font-family: 'Karla', Arial, sans-serif;
            font-weight: 500;
            padding: 0px;
            margin: 0px;
            box-sizing: border-box;
            width: 8.5in;
            background-image: url('${bgImageBase64 || ""}');
            background-size: 8.5in 14in;
            background-repeat: repeat-y;
            background-position: top left;
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
            color-adjust: exact;
        }
        .content-wrapper {
            padding: 30px 25px; /* Consistent padding: top 30px, sides 25px */
            /* Bottom space handled by tfoot spacer row (same approach as top spacer) */
            width: 100%;
            box-sizing: border-box;
            position: relative;
            background: transparent;
        }
        
        /* Footer for page numbers - positioned independently of content */
        body {
            position: relative;
            min-height: 14in;
        }
        
        .footer {
            display: flex;
            align-items: center;
            justify-content: center;
            gap: 4px;
        }
        
        .footer .page-number {
            display: flex;
            align-items: center;
            gap: 4px;
        }
        
        .footer .page-number .number {
            font-weight: 800;
            color: #000;
        }
        
        /* Page numbers will be set via CSS counter in print media */
        .footer .page-number .number {
            /* Empty by default, will be populated by CSS counter in print */
        }
        
        .footer .page-number .separator {
            color: #000;
        }
        
        .footer .page-number .label {
            color: #999;
            font-weight: normal;
        }
        
        table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 0; /* No bottom margin - bottom padding handled by wrapper */
        }
        
        /* Main table only: 6 equal columns (100%/6 each); colspan N = N/6 width.
           Letterhead offset only on outer report table — not nested WYSIWYG tables. */
        table.main-table {
            table-layout: fixed;
            width: 100%;
            margin-top: -30px; /* Adjusted: 195px desired - 225px spacer = -30px offset */
        }
        td.flex-wysiwyg-value table {
            margin-top: 0;
            margin-bottom: 2px;
            width: 100%;
            border-collapse: collapse;
            table-layout: auto;
        }
        td.flex-wysiwyg-value table th,
        td.flex-wysiwyg-value table td {
            width: auto;
            text-align: start;
            text-transform: none;
            vertical-align: top;
        }
        table.main-table col.col-1,
        table.main-table col.col-2,
        table.main-table col.col-3,
        table.main-table col.col-4,
        table.main-table col.col-5 { width: 16.666% !important; }
        table.main-table col.col-6 { width: 16.668% !important; }
        table.main-table td:not([colspan]),
        table.main-table th:not([colspan]) { width: 16.666% !important; min-width: 16.666% !important; max-width: 16.666% !important; }
        table.main-table td[colspan="2"],
        table.main-table th[colspan="2"] { width: 33.333% !important; min-width: 33.333% !important; max-width: 33.333% !important; }
        table.main-table td[colspan="3"],
        table.main-table th[colspan="3"] { width: 50% !important; min-width: 50% !important; max-width: 50% !important; }
        table.main-table td[colspan="4"],
        table.main-table th[colspan="4"] { width: 66.666% !important; min-width: 66.666% !important; max-width: 66.666% !important; }
        table.main-table td[colspan="5"],
        table.main-table th[colspan="5"] { width: 83.333% !important; min-width: 83.333% !important; max-width: 83.333% !important; }
        table.main-table td[colspan="6"],
        table.main-table th[colspan="6"] { width: 100% !important; min-width: 100% !important; max-width: 100% !important; }
        /* Zero-height hidden row to force 6 equal columns; no border. */
        table.main-table tr.column-definition-row {
            height: 0 !important; min-height: 0 !important; max-height: 0 !important; line-height: 0 !important; border: none !important;
        }
        table.main-table tr.column-definition-row td {
            height: 0 !important; min-height: 0 !important; max-height: 0 !important;
            padding: 0 !important; margin: 0 !important; border: none !important; border-width: 0 !important;
            visibility: hidden !important; line-height: 0 !important; overflow: hidden !important; font-size: 0 !important;
        }
       
        /* Removed single-page stretching CSS to allow proper JS measurement */
        /* This was causing JS to think all content fits on one page */
body.single-page{
        height: 100%;
            min-height: 14in; /* Legal page height */
            height: 100%;
            display: flex;
            flex-direction: column;
        }
        body.single-page .main-table {
            flex: 1;
            height: 100% !important;
            min-height: calc(100% - 225px);
            /* background-color: red;
            border-top: 5px solid green; */
        }

        body.single-page .content-wrapper {
            min-height: 14in; /* Legal page height */
            height: 100%;
            display: flex;
            flex-direction: column;
        }

        thead {
            display: table-header-group;
        }
        
        /* Spacer row provides 225px spacing when thead repeats on new pages */
        /* On first page: table margin -30px + spacer 225px = 195px total */
        /* On new pages: spacer 225px = 225px total */
        thead .spacer-row {
            height: 225px; /* 225px spacing for new pages, also used on first page */
            border: none;
            visibility: hidden;
        }
        
        thead .spacer-row td {
            border: none;
            padding: 0;
            height: 225px;
            line-height: 225px;
        }
        
        tbody {
            display: table-row-group;
        }
        
        tfoot {
            display: table-footer-group;
        }
        
        /* Bottom spacer row provides reserved space at bottom (same approach as top spacer) */
        /* This spacer repeats on every page, ensuring bottom space is always reserved */
        tfoot .spacer-row {
            height: var(--bottom-space); /* Uses CSS variable - change in one place */
            border: none;
            visibility: hidden;
        }
        
        tfoot .spacer-row td {
            border: none;
            padding: 0;
            height: var(--bottom-space);
            line-height: var(--bottom-space);
        }
        
        /* Footer row with page number and continue text */
        tfoot .footer-row {
            height: 30px;
            border-top: 1px solid #e0e0e0;
        }
        
        tfoot .footer-row td {
            border: none;
            padding: 8px 10px;
            font-size: 10px;
            text-align: left;
            vertical-align: middle;
        }
        
        tfoot .footer-row .page-number {
            font-weight: 800;
            color: #000;
        }
        
        tfoot .footer-row .continue-text {
            text-align: right;
            color: #666;
        }
        
        /* Hide continue text on last page */
        body.last-page tfoot .footer-row .continue-text,
        table.last-page tfoot .footer-row .continue-text {
            display: none;
        }
        
        /* Hide footer completely on single-page reports */
        body.single-page tfoot .footer-row {
            display: none;
        }
        
        /* NO PAGE-BREAK CSS - All splitting is handled by JavaScript */
        /* JS will ensure rows stay together and split at proper boundaries */
        
        /* Ensure background image appears on every page */
        @media print {
            body {
                background-image: url('${bgImageBase64 || ""}');
                background-size: 8.5in 14in;
                background-repeat: repeat-y;
                background-position: top left;
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
                color-adjust: exact;
            }
            
            .content-wrapper {
                padding: 30px 25px; /* Consistent padding on all pages */
                /* Bottom space handled by tfoot spacer row (repeats on every page) */
            }
            
            /* Footer appears on each page - no page-break needed (JS handles splitting) */
            
            /* Page counter for footer */
            .footer .page-number .number::before {
                content: counter(page);
            }
            
            /* Ensure each page section has proper padding */
            @page {
                margin: 0;
                size: 8.5in 14in;
            }
            
            /* Page counter for footer - counter(page) is built-in for print media */
            .footer .page-number .number {
                display: inline-block;
            }
            
            /* Page counter - counter(page) is built-in for print media */
            /* Note: This may not work with Puppeteer, page numbers may need to be injected via JavaScript */
            .footer .page-number .number::before {
                content: counter(page);
                font-weight: 800;
                color: #000;
            }
            
            thead {
                display: table-header-group;
            }
            
            tbody {
                display: table-row-group;
            }
            
            tfoot {
                display: table-footer-group;
            }
            
            /* Footer styling in print */
            tfoot .footer-row {
                border-top: 1px solid #e0e0e0;
            }
            
            /* Page number styling - JavaScript will set the actual page number */
            tfoot .footer-row .page-number .page-number-value {
                display: inline-block;
                font-size: 11px;
                font-weight: 800;
            }
            
            /* Hide continue text on last page */
            body.last-page tfoot .footer-row .continue-text,
            table.last-page tfoot .footer-row .continue-text {
                display: none !important;
            }
            
            /* Hide footer completely on single-page reports */
            body.single-page tfoot .footer-row {
                display: none !important;
            }
            
            /* NO PAGE-BREAK CSS IN PRINT MODE - JavaScript handles all splitting */
            /* This ensures rows are never broken mid-way across pages */
            
            /* Force backgrounds and images to print */
            * {
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                color-adjust: exact !important;
            }
        }

        th, td {
            border: 1px solid #000;
            padding: 4px;
            text-align: center;
            font-size: 10.5px;
            text-transform: uppercase;
            word-wrap: break-word;
        }
        th, b, strong {
            font-weight: 800;
        }
        [style*="font-weight: bold"],
        [style*="font-weight:bold"],
        [style*="font-weight: 700"],
        [style*="font-weight:700"],
        [style*="font-weight: bolder"],
        [style*="font-weight:bolder"] {
            font-weight: 800 !important;
        }
        /* WYSIWYG flex value only — not forced center/uppercase */
        td.flex-wysiwyg-value {
            text-align: start;
            text-transform: none;
            white-space: pre-wrap;
        }
        td.flex-wysiwyg-value table td,
        td.flex-wysiwyg-value table th {
            white-space: normal;
        }
        tr.stack-gap-row td {
            border: none;
            height: 8px;
            padding: 0;
            background: transparent;
        }
        tr.stack-heading-row th {
            background: #eee6ea;
            text-align: center;
            font-weight: 800;
        }
        tr.stack-heading-row.flex-field-heading th {
            font-weight: 500;
        }
        table.main-table th[colspan="6"] {
            background-color: #eee6ea;
        }
        table.main-table tr.report-title-row th {
            background: transparent;
            background-color: transparent;
        }
        th,
        table.main-table td[colspan="6"] {
            padding-top: 5px;
            padding-bottom: 5px;
        }
        table.main-table tr.stack-gap-row td,
        table.main-table tr.spacer-row td {
            padding: 0;
        }
        table.main-table tr.tyre-image-row td,
        table.main-table tr.signature-row td {
            padding: 4px;
        }
        tr.stack-text-row td {
            text-align: left;
            font-weight: 500;
            white-space: pre-wrap;
        }
        table.main-table tr.stack-text-row + tr.stack-text-row > td {
            border-top: none;
            padding-top: 0;
        }
        table.main-table tr.stack-text-row:has(+ tr.stack-text-row) > td {
            padding-bottom: 2px;
        }
        table.main-table tr.stack-text-row table {
            width: 100%;
            border-collapse: collapse;
        }
        table.main-table tr[data-stack-table] + tr[data-stack-table-cont] tr[data-repeat-header] {
            display: none;
        }
        table.main-table tr.stack-text-row table td,
        table.main-table tr.stack-text-row table th {
            width: auto !important;
            min-width: 0 !important;
            max-width: none !important;
            text-align: start;
            text-transform: none;
            vertical-align: top;
            white-space: normal;
        }
        table.main-table th,
        table.main-table td {
            box-sizing: border-box;
            overflow: hidden;
            overflow-wrap: break-word;
        }
        table.main-table tr.tyre-image-row td,
        table.main-table tr.signature-row td {
            overflow: visible;
        }
        
        ${reportTypeSelection === "Rough" ? `
        /* Watermark for Rough reports - appears on every page */
        .watermark {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%) rotate(-45deg);
            font-size: 120px;
            font-weight: 800;
            color: rgba(0, 0, 0, 0.15);
            z-index: 9999;
            pointer-events: none;
            user-select: none;
            white-space: nowrap;
            font-family: 'Karla', Arial, sans-serif;
        }
        
        @media print {
            .watermark {
                position: fixed;
                top: 50%;
                left: 50%;
                transform: translate(-50%, -50%) rotate(-45deg);
                -webkit-print-color-adjust: exact;
                print-color-adjust: exact;
                color-adjust: exact;
            }
        }
        ` : ''}
    </style>
</head>
<body>
    ${reportTypeSelection === "Rough" ? '<div class="watermark">Rough</div>' : ''}
    <div class="content-wrapper">
        <table class="main-table" style="min-height: calc(100% - 225px);">
        <colgroup>
            <col class="col-1"><col class="col-2"><col class="col-3"><col class="col-4"><col class="col-5"><col class="col-6">
        </colgroup>
        <thead>
        <tr class="column-definition-row" aria-hidden="true">
            <td style="width: 16.666%; border: none !important; border-width: 0;"></td><td style="width: 16.666%; border: none !important; border-width: 0;"></td><td style="width: 16.666%; border: none !important; border-width: 0;"></td><td style="width: 16.666%; border: none !important; border-width: 0;"></td><td style="width: 16.666%; border: none !important; border-width: 0;"></td><td style="width: 16.668%; border: none !important; border-width: 0;"></td>
        </tr>
        <tr class="spacer-row">
            <td colspan="6" style="height: 225px; border: none; padding: 0;"></td>
        </tr>
        <tr class="report-title-row">
            <th colspan="6">${extraData.bank_name}</th>
        </tr>
        <tr class="report-title-row">
            <th colspan="6">${formData.valueation_report_for_heading}</th>
        </tr>
        <tr class="general-details-row" data-first-page-only="true">
            <th colspan="6">${formData.general_details_heading}</th>
        </tr>
        <tr>
            <td>REF NO.</td>
            <td colspan="2">${formData.ref_no_year}/${formData.ref_no_bank}/${formData.state_name
        }/${formData.ref_no_code}/${formData.ref_no_month}${formData.ref_no_id}</td>
            <td style="text-transform: uppercase;">${formData.report_date_heading}:</td>
            <td colspan="2">${formData.rev_report_date}</td>
        </tr>
        </thead>
        <tbody>
        <tr>
            <td>VALUER NAME:</td>
            <td colspan="2">${formData.valuer_name}</td>
            <td>${formData.valuer_name === "VALUETECH SOLUTIONS" ? "Licence No." : "SLA NO:"}</td>
            <td colspan="2">${formData.license_no}</td>
        </tr>
        <tr>
            <td>VALUER CONTACT:</td>
            <td colspan="5">${formData.valuer_contact}</td>
        </tr>
        <tr>
            <td>VALUATION PURPOSE:</td>
            <td colspan="2">${formData.valuation_purpose}</td>
            <td>INITIATED BY:</td>
            <td colspan="2">${renderFieldValue(formData.initiated_by)}</td>
        </tr>
        <tr>
            <td>DATE OF INSPECTION:</td>
            <td colspan="2">${formData.date_of_inspection}</td>
            <td>PLACE OF INSPECTION:</td>
            <td colspan="2">${renderFieldValue(formData.place_of_inspection)}</td>
        </tr>
        <tr>
            <td>REGISTERED OWNER NAME:</td>
            <th colspan="5">${formData.registered_owner_name}</th>
        </tr>
        <tr>
            <td>ADDRESS:</td>
            <td colspan="5">${renderFieldValue(formData.registered_owner_address)}</td>
        </tr>
        <tr>
            <td>PROPOSED OWNER NAME:</td>
            <th colspan="5">${formData.proposed_owner_name}</th>
        </tr>
        <tr data-proposed-owner-address="true">
            <td>ADDRESS:</td>
            <td colspan="5">${renderFieldValue(formData.proposed_owner_address)}</td>
        </tr>
        <tr>
            <th colspan="6">${formData.inspected_equipment_heading}</th>
        </tr>
        ${showRegistrationSection
            ? `
        <tr>
            <td>REGISTRATION NO:</td>
            <td colspan="2">${registrationNo}</td>
            <td>REGISTRATION DATE:</td>
            <td colspan="2">${registrationDateDisplay}</td>
        </tr>
        <tr>
            <td>REGISTERED LOCATION:</td>
            <td colspan="5">${registeredLocation}</td>
        </tr>`
            : ""
        }
        ${formData.supplier_names ? `
        <tr>
            <td>OWNER SERIAL NO:</td>
            <td>${formData.owner_serial_no}</td>
            <td>MANUFACTURE YEAR:</td>
            <td>${formData.manufacture_year}</td>
            <td>SUPPLIER NAME:</td>
            <td>${formData.supplier_names}</td>
        </tr>
            ` : `
        <tr>
            <td>OWNER SERIAL NO:</td>
            <td colspan="2">${formData.owner_serial_no}</td>
            <td>MANUFACTURE YEAR:</td>
            <td colspan="2">${formData.manufacture_year}</td>
        </tr>`}
        
        
        <tr>
            <td>ASSET MAKE:</td>
            <td colspan="2">${formData.asset_make}</td>
            <td>MODEL:</td>
            <td colspan="2">${formData.model}</td>
        </tr>
        <tr>
            <td>${formData.engine_no_heading || "ENGINE NO./ DETAIL:"}</td>
            <td colspan="2">${formData.engine_no_detail}</td>
            <td>${formData.chassis_no_heading || "CRANE CHASSIS NO:"}</td>
            <td colspan="2">${formData.crane_chassis_no}</td>
        </tr>
        <tr>
            <td>BODY TYPE:</td>
            <td colspan="2">${formData.body_type}</td>
            <td>FUEL TYPE:</td>
            <td colspan="2">${formData.crane_model_code || "N/A"}</td>
        </tr>
        <tr>
            <td>HOURS METER READING:</td>
            <td colspan="2">${formData.hours_meter_reading}</td>
            <td style="text-transform: uppercase;">${formData.invoice_no_heading || "INVOICE NO. & DATE:"}</td>
            <td colspan="2">
                ${formData.invoice_no_date
            ? formData.invoice_no_date
            : "NOT AVAILABLE"
        }
            </td>
        </tr>
        <tr>
            <td>HYP WITH:</td>
            <td colspan="2">${renderFieldValue(formData.hyp_with)}</td>
            <td>HYP FROM DATE:</td>
            <td colspan="2">
                ${formData.hyp_from_date
            ? formData.hyp_from_date
            : "NOT AVAILABLE"
        }
            </td>
        </tr>
        ${generateAdditionalRows(formData, "inspected")}
        ${generateFlexibleFieldsForSection(
            formData.flexible_fields || [],
            "INSPECTED_EQUIPMENT_DETAILS"
        )}
        <tr>
            <th colspan="6">${formData.comments_on_equipment_heading}</th>
        </tr>
        <tr>
            <td>ASSET CLASSIFICATION:</td>
            <td colspan="2">${formData.asset_classification}</td>
            <td>NO OF CYLINDER:</td>
            <td colspan="2">${formData.no_of_cylinder} CYLINDER</td>
        </tr>
        <tr>
            <td>ENGINE CONDITION:</td>
            <td colspan="2">${formData.engine_condition}</td>
            <td>CHASSIS CONDITION:</td>
            <td colspan="2">${formData.chassis_condition}</td>
        </tr>
        <tr>
            <td>BODY CONDITION:</td>
            <td colspan="2">${formData.body_condition}</td>
            <td>CABIN CONDITION:</td>
            <td colspan="2">${formData.cabin_condition}</td>
        </tr>
        <tr>
            <td>ELECTRICAL CONDITION:</td>
            <td colspan="2">${formData.electrical_condition}</td>
            <td>GEAR TRANSMISSION:</td>
            <td colspan="2">${formData.gear_transmission}</td>
        </tr>
        <tr>
            <td>BATTERY AVAILABLE-YES/NO:</td>
            <td colspan="2">${formData.battery_available}</td>
            <td>${formData.machine_weight_heading || "GROSS MACHINE WEIGHT:"}</td>
            <td colspan="2">${formData.gross_machine_weight}</td>
        </tr>
        ${formData.fix_but_flex_heading_1 &&
            formData.fix_but_flex_value_1 &&
            formData.fix_but_flex_heading_2 &&
            formData.fix_but_flex_value_2 &&
            formData.fix_but_flex_heading_3 &&
            formData.fix_but_flex_value_3
            ? `<tr>
            <td>${formData.fix_but_flex_heading_1}</td>
            <td>${formData.fix_but_flex_value_1}</td>
            <td>${formData.fix_but_flex_heading_2}</td>
            <td>${formData.fix_but_flex_value_2}</td>
            <td>${formData.fix_but_flex_heading_3}</td>
            <td>${formData.fix_but_flex_value_3}</td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_title_1 &&
            formData.fix_but_flex_title_2 &&
            formData.fix_but_flex_title_3
            ? `<tr>
            <td colspan="2">${formData.fix_but_flex_title_1}</td>
            <td colspan="2">${formData.fix_but_flex_title_2}</td>
            <td colspan="2">${formData.fix_but_flex_title_3}</td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_4 &&
            formData.fix_but_flex_value_4 &&
            formData.fix_but_flex_heading_5 &&
            formData.fix_but_flex_value_5 &&
            formData.fix_but_flex_heading_6 &&
            formData.fix_but_flex_value_6
            ? `<tr>
            <td>${formData.fix_but_flex_heading_4}</td>
            <td>${formData.fix_but_flex_value_4}</td>
            <td>${formData.fix_but_flex_heading_5}</td>
            <td>${formData.fix_but_flex_value_5}</td>
            <td>${formData.fix_but_flex_heading_6}</td>
            <td>${formData.fix_but_flex_value_6}</td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_7 &&
            formData.fix_but_flex_value_7 &&
            formData.fix_but_flex_heading_8 &&
            formData.fix_but_flex_value_8 &&
            formData.fix_but_flex_heading_9 &&
            formData.fix_but_flex_value_9
            ? `<tr>
            <td>${formData.fix_but_flex_heading_7}</td>
            <td>${formData.fix_but_flex_value_7}</td>
            <td>${formData.fix_but_flex_heading_8}</td>
            <td>${formData.fix_but_flex_value_8}</td>
            <td>${formData.fix_but_flex_heading_9}</td>
            <td>${formData.fix_but_flex_value_9}</td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_10 &&
            formData.fix_but_flex_value_10 &&
            formData.fix_but_flex_heading_11 &&
            formData.fix_but_flex_value_11 &&
            formData.fix_but_flex_heading_12 &&
            formData.fix_but_flex_value_12
            ? `<tr>
            <td>${formData.fix_but_flex_heading_10}</td>
            <td>${formData.fix_but_flex_value_10}</td>
            <td>${formData.fix_but_flex_heading_11}</td>
            <td>${formData.fix_but_flex_value_11}</td>
            <td>${formData.fix_but_flex_heading_12}</td>
            <td>${formData.fix_but_flex_value_12}</td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_top_heading_13 &&
            formData.fix_but_flex_heading_13 &&
            formData.fix_but_flex_value_13 &&
            formData.fix_but_flex_heading_14 &&
            formData.fix_but_flex_value_14 &&
            formData.fix_but_flex_heading_15 &&
            formData.fix_but_flex_value_15
            ? `<tr>
            <td>${formData.fix_but_flex_top_heading_13}</td>
            <td colspan="5" style="padding: 0; margin: 0;">
                <div style="display: flex; width: 100%; height: 100%;">
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_13}
                    </div>
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_13}
                    </div>
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_14}
                    </div>
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_14}
                    </div>
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_15}
                    </div>
                    <div style="flex: 1; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_15}
                    </div>
                </div>
            </td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_16 &&
            formData.fix_but_flex_value_16 &&
            formData.fix_but_flex_heading_17 &&
            formData.fix_but_flex_value_17
            ? `<tr>
            <td>${formData.fix_but_flex_heading_16}</td>
            <td colspan="2">${formData.fix_but_flex_value_16}</td>
            <td>${formData.fix_but_flex_heading_17}</td>
            <td colspan="2">${formData.fix_but_flex_value_17}</td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_18 &&
            formData.fix_but_flex_value_18 &&
            formData.fix_but_flex_heading_19 &&
            formData.fix_but_flex_value_19 &&
            formData.fix_but_flex_heading_20 &&
            formData.fix_but_flex_value_20
            ? `<tr>
            <td>${formData.fix_but_flex_heading_18}</td>
            <td colspan="2" style="padding: 0; margin: 0;">
                <div style="display: flex; width: 100%; height: 100%;">
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_18}
                    </div>
                    <div style="flex: 1; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_19}
                    </div>
                </div>
            </td>
            <td>${formData.fix_but_flex_value_19}</td>
            <td colspan="2" style="padding: 0; margin: 0;">
                <div style="display: flex; width: 100%; height: 100%;">
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_20}
                    </div>
                    <div style="flex: 1; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_20}
                    </div>
                </div>
            </td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_21 &&
            formData.fix_but_flex_value_21 &&
            formData.fix_but_flex_heading_22 &&
            formData.fix_but_flex_value_22 &&
            formData.fix_but_flex_heading_23 &&
            formData.fix_but_flex_value_23
            ? `<tr>
            <td>${formData.fix_but_flex_heading_21}</td>
            <td colspan="2" style="padding: 0; margin: 0;">
                <div style="display: flex; width: 100%; height: 100%;">
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_21}
                    </div>
                    <div style="flex: 1; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_22}
                    </div>
                </div>
            </td>
            <td>${formData.fix_but_flex_value_22}</td>
            <td colspan="2" style="padding: 0; margin: 0;">
                <div style="display: flex; width: 100%; height: 100%;">
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_heading_23}
                    </div>
                    <div style="flex: 1; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.fix_but_flex_value_23}
                    </div>
                </div>
            </td>
        </tr>`
            : ""
        }
        ${formData.fix_but_flex_heading_24 &&
            formData.fix_but_flex_value_24 &&
            formData.fix_but_flex_heading_25 &&
            formData.fix_but_flex_value_25
            ? `<tr>
            <td>${formData.fix_but_flex_heading_24}</td>
            <td colspan="2">${formData.fix_but_flex_value_24}</td>
            <td>${formData.fix_but_flex_heading_25}</td>
            <td colspan="2">${formData.fix_but_flex_value_25}</td>
        </tr>`
            : ""
        }
        ${generateAdditionalRows(formData, "comments")}
        ${generateFlexibleFieldsForSection(
            formData.flexible_fields || [],
            "COMMENTS_ON_EQUIPMENT_AT_THE_TIME_OF_INSPECTION"
        )}
        <tr>
            <th>DAMAGES IF ANY:</th>
            <td colspan="5">
                ${formData.damages_if_any
            ? formData.damages_if_any
            : "NOT VISIBLE"
        }
            </td>
        </tr>
        <tr>
            <th colspan="6">${formData.rc_permit_tax_fitness_insurance_heading}</th>
        </tr>
        <tr>
            <td>RC BOOK VERIFIED:</td>
            <td>${formData.rc_book_verified}</td>
            <td>BILL OF ENTRY:</td>
            <td>${formData.bill_of_entry}</td>
            <td>BILL OF LADING:</td>
            <td>
                ${formData.bill_of_lading
                    ? formData.bill_of_lading
                    : "NOT AVAILABLE"}
            </td>
        </tr>
        <tr>
            <td rowspan="2">${formData.proforma_invoice_heading || "PROFORMA INVOICE VERIFIED"}:</td>
            <td rowspan="2">${formData.proforma_invoice_verified}</td>
            <td rowspan="2">CHARTED ENGINEER CERTIFICATE:</td>
            <td rowspan="2">
                ${formData.chartered_engineer_certificate
                    ? formData.chartered_engineer_certificate
                    : "NOT AVAILABLE"}
            </td>
            <td>TAX UPTO:</td>
            <td>
                ${formData.tax_upto
                    ? formData.tax_upto === "00-00-0000"
                        ? "LTT"
                        : formData.tax_upto
                    : "NOT AVAILABLE"}
            </td>
        </tr>
        <tr>
            
            <td>FITNESS UPTO:</td>
            <td>
                ${formData.fitness_upto
                    ? formData.fitness_upto
                    : "NOT AVAILABLE"}
            </td>
        </tr>
        <tr>
            <td>INSURANCE CO.Name:</td>
            <td colspan="2">
                ${formData.insurance_co_name
            ? formData.insurance_co_name
            : "NOT AVAILABLE"
        }
            </td>
            <td>POLICY NO:</td>
            <td colspan="2">
                ${formData.policy_no ? formData.policy_no : "NOT AVAILABLE"}
            </td>
        </tr>
        <tr>
            <td rowspan="2">INSURANCE VAL. DATE:</td>
            <td rowspan="2" colspan="2">
                ${formatPeriodOfInsurance(formData.insurance_valid_date)}
            </td>
            <td>INSURED VALUE:</td>
            <td colspan="2">
                RS. ${formData.insured_value
            ? formData.insured_value
            : "NOT AVAILABLE"
        }
            </td>
        </tr>
        <tr>
            <td>INS VERIFIED:</td>
            <td colspan="2">${formData.insurance_verified}</td>
        </tr>
        <tr>
            <th colspan="6">${formData.overall_feedback_heading}</th>
        </tr>
        <tr>
            <td>INVOICE COST:</td>
            <td colspan="2">Rs. ${formData.invoice_cost}</td>
            <td>DEPRECIATION % & VALUE:</td>
            <td>${formData.depreciation}%</td>
            <td>Rs. ${formData.depreciation_value}</td>
        </tr>
        <tr>
            <td>APPRAISER VALUE:</td>
            <td colspan="2">Rs. ${formData.appraiser_value}</td>
            <td>${formData.fair_market_value_heading || "FAIR MARKET VALUE:"}</td>
            <th colspan="2">Rs. ${formData.fair_market_value}</th>
        </tr>
        <tr class="photo-collage-row">
            <td>NO OF PHOTOGRAPH:</td>
            <td colspan="3">${String(formData.no_of_photograph || "").toUpperCase().trim() === "NOT APPLICABLE" ? "NOT APPLICABLE" : `${formData.no_of_photograph} PHOTOS`}</td>
            <th rowspan="2" colspan="2">AMOUNT IN WORDS :- ${formData.amount_in_words
        }</th>
        </tr>
        <tr class="collage-row">
            <td>NO OF COLLAGE:</td>
            <td colspan="3">${String(formData.no_of_collage || "").toUpperCase().trim() === "NOT APPLICABLE" ? "NOT APPLICABLE" : `${formData.no_of_collage} COLLAGE`}</td>
        </tr>
        ${stackedSectionBlock("VALUER COMMENTS/REMARKS:", renderFieldValue(formData.valuer_comments_remarks))}
        ${formData.valuer_special_remarks != null &&
            formData.valuer_special_remarks !== ""
            ? stackedSectionBlock("VALUER SPECIAL REMARKS:", formData.valuer_special_remarks)
            : ""
        }
        ${generateFlexibleFieldsForSection(
            formData.flexible_fields || [],
            "OVER_ALL_FEED_BACK_OF_THE_INSPECTED"
        )}
        ${stackedSectionBlock(
            "DECLARATION:",
            `The aforesaid ${extraData.cat} / ${extraData.subCat} ${extraData.childCat} ${String(formData.valuation_purpose || "").toUpperCase().trim() === "FINANCIAL USAGE / DESKTOP VALUATION"
            ? "inspected by us as per provided documents only. "
            : `inspected by us & found in ${formData.declaration} on the date of my inspection.`
        }This Report issued for ${formData.valuation_purpose} ${formData.valuation_purpose == "REPO PURPOSE" ? "(REPO)" : ""} of ${extraData.bank_name}, ${extraData.branch_name}, ${extraData.state_name} Only.`,
            ' style="text-transform: none;"'
        )}
        ${stackedSectionBlock(
            "DISCLAIMER:",
            `THIS REPORT IS GENERATED BY THE ${formData.valuer_name} AT THE SOLE REQUEST OF ${extraData.bank_name} WHOM, THIS VALUATION REPORT IS ADDRESSED AND IS TO BE USED SOLELY BY THE SAID PARTY FOR THE STATED PURPOSE ONLY. ${formData.valuer_name} WILL NOT BE HELD LIABLE FOR ANY LOSS OR LIABLITY SUSTAINED BY ANY PARTY RELYING ON THIS VALUATION REPORT. ${formData.valuer_name} HAS RELIED ON THE DATA PROVIDED BY THE CLIENT & HAS NOT VERIFIED GENIUNENESS THEREOFF. AS THERE IS NO STANDARD PRICE LIST FOR PRE-OWNED/USED MACHINERY / CRANE, THIS VALUATION INDICATED IN THE REPORT IS OUR PROFESSIONAL OPINION ONLY ON THE MARKET VALUE OF THE PRODUCT SHOWN IN COLLAGE OR IN DETAILS BASED ON STANDARD VALUATION METHODOLOGY & PROCEDURES CALCULATING FLUCTUATIONS & LIMITATIONS OF VALUATED PRODUCTS. ACUAL REALISATION MAY DIFFER FROM THE VALUATION INDICATED IN THE REPORT. ${formData.valuer_name} (SIGNATORY & EMPLOYEES WILL NOT BE HELD LIABLE FOR ANY DIRECT, INDIRECT CONSEQUENTIAL OR EXEMPLARY DAMEGES FOR ANY LOSS RESULTING FROM THE USE OF THIS REPORT. ${formData.valuer_name} IS NOT RESPONSIBLE FOR VERIFYING THE GENUINENESS OF THE PROVIDED DOCUMENTS. THE VALUATION OF ASSET IS PRIMARILY BASED ON THE CONDITION OF THE MACHINERY AT THE TIME OF INSPECTION & SURVEY. TO GIVE LOAN TO THE APPLICANT IS THE RESPONSIBILITY OF THE FINANCE COMPANY/BANK. WE ARE NOT RESPONSIBLE OR CONCERNED FOR THE SAME.`,
            ' style="text-transform: none;"'
        )}
        <tr class="stack-gap-row">
            <td colspan="6"></td>
        </tr>
        <tr class="tyre-image-row">
            <td colspan="6" style="height: 58px; position: relative; overflow: hidden; max-width: 0; text-align: center;">
                ${formData.tyre_image_base64
            ? `<img src="${formData.tyre_image_base64}" style="max-width: 100%; max-height: 70px; width: auto; height: auto; object-fit: contain; object-position: center center; display: block; margin: 0 auto; position: relative; z-index:1;" alt="">`
            : ""
        }
            </td>
        </tr>
        <tr class="signature-row">
            <td colspan="6" style="height: 48px; position: relative;">
                ${stampImageBase64 ? `<img src="${stampImageBase64}" alt="stamp" style="position:absolute; left:50%; bottom: -5px; transform:translateX(calc(-50% - 250px)); height: 125px; z-index:2; pointer-events:none;" />` : ""}
                SIGNATURE WITH SEAL & STAMP
            </td>
        </tr>
        </tbody>
        <tfoot>
            <tr class="footer-row">
                <td colspan="3" class="page-number">
                    <span class="page-number-value" data-page-number="">Page 1</span>
                </td>
                <td colspan="3" class="continue-text">
                    Continue to next page...
                </td>
            </tr>
            <tr class="spacer-row">
                <td colspan="6" style="height: var(--bottom-space); border: none; padding: 0;"></td>
            </tr>
        </tfoot>
    </table>
    </div>
</body>
</html>
  `;
}

/**
 * Generate additional rows for inspected or comments sections
 * @param {Object} formData - Form data
 * @param {string} type - 'inspected' or 'comments'
 * @returns {string} HTML for additional rows
 */
function generateAdditionalRows(formData, type) {
    let html = "";
    const prefix =
        type === "inspected"
            ? "additional_rows_inspected"
            : "additional_rows_comments";

    // First additional row
    if (formData[`${prefix}_headding_1`] || formData[`${prefix}_value_1`]) {
        html += `
    <tr>
        <td>${formData[`${prefix}_headding_1`] || ""}</td>
        <td colspan="5">${formData[`${prefix}_value_1`] || ""}</td>
    </tr>
    `;
    }

    // Second and third additional rows (combined)
    if (
        formData[`${prefix}_headding_2`] ||
        formData[`${prefix}_value_2`] ||
        formData[`${prefix}_headding_3`] ||
        formData[`${prefix}_value_3`]
    ) {
        html += `
    <tr>
        <td>${formData[`${prefix}_headding_2`] || ""}</td>
        <td colspan="2">${formData[`${prefix}_value_2`] || ""}</td>
        <td>${formData[`${prefix}_headding_3`] || ""}</td>
        <td colspan="2">${formData[`${prefix}_value_3`] || ""}</td>
    </tr>
    `;
    }

    return html;
}

/**
 * Generate HTML for flexible fields within a specific section
 * @param {Array} flexibleFields - Array of flexible field objects
 * @param {string} sectionName - The section name to filter fields for
 * @returns {string} HTML for flexible fields in the specified section
 */
function generateFlexibleFieldsForSection(flexibleFields, sectionName) {
    if (!flexibleFields || flexibleFields.length === 0) {
        return "";
    }

    // Filter fields for the specific section
    const sectionFields = flexibleFields.filter(
        (field) => field.section_name === sectionName
    );

    if (sectionFields.length === 0) {
        return "";
    }

    const isWysiwygFlexSection =
        sectionName === "OVER_ALL_FEED_BACK_OF_THE_INSPECTED";

    if (isWysiwygFlexSection) {
        return sectionFields
            .map((field) =>
                stackedSectionBlock(
                    field.field_label || "",
                    field.field_value || "",
                    ' class="flex-wysiwyg-value"',
                    "flex-field-heading"
                )
            )
            .join("");
    }

    let html = "";

    // Process fields row by row, ensuring total columns don't exceed 6
    let i = 0;
    while (i < sectionFields.length) {
        html += "<tr>";
        let currentRowColumns = 0;

        // Add fields to current row until we reach 6 columns or run out of fields
        while (i < sectionFields.length && currentRowColumns < 6) {
            const field = sectionFields[i];
            const colSpan = field.col_span ? parseInt(field.col_span) : 2;

            // Calculate how many columns this field will take
            let fieldColumns;
            let valueColSpan;

            if (colSpan === 1) {
                // col_span 1: label (1 col) + value (5 cols) = 6 total columns
                fieldColumns = 6;
                valueColSpan = 5;
            } else {
                // col_span 2: label (1 col) + value (2 cols) = 3 total columns
                fieldColumns = 3;
                valueColSpan = 2;
            }

            // Check if this field fits in the current row
            if (currentRowColumns + fieldColumns <= 6) {
                const valueTdClass = isWysiwygFlexSection
                    ? ' class="flex-wysiwyg-value"'
                    : "";
                html += `
          <td>${field.field_label || ""}</td>
          <td colspan="${valueColSpan}"${valueTdClass}>${renderFieldValue(field.field_value || "")}</td>
        `;
                currentRowColumns += fieldColumns;
                i++;
            } else {
                // Field doesn't fit, break to next row
                break;
            }
        }

        // Fill remaining columns in the row if needed
        if (currentRowColumns < 6) {
            const remainingColumns = 6 - currentRowColumns;
            html += `<td colspan="${remainingColumns}"></td>`;
        }

        html += "</tr>";
    }

    return html;
}

module.exports = {
    generateCEReportHTML,
};
