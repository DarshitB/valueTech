/**
 * Helper function to render HTML content from field values
 * Preserves HTML tags and converts line breaks to <br> tags
 * This is used by CV report template and its helper functions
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
 * Format period_of_insurance as "From 00:00 Hrs of DD/MM/YYYY To 23:59 Hrs Midnight Of DD/MM/YYYY".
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
 * CV Report Template
 * This template generates HTML for Commercial Vehicle reports
 *
 * @param {Object} formData - Form data for the report
 * @param {Object} extraData - Extra data (bank info, categories, etc.)
 * @param {string} bgImageBase64 - Background image as base64
 * @param {string|null} stampImageBase64 - Optional stamp image (base64)
 * @returns {string} HTML content
 */
function generateCVReportHTML(
    formData,
    extraData,
    bgImageBase64,
    stampImageBase64,
    reportTypeSelection
) {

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
        /* Letterhead offset only for the outer report table */
        table.main-table {
            margin-top: -30px; /* Adjusted: 195px desired - 225px spacer = -30px offset */
        }
        /* Nested tables in flex WYSIWYG must not pull up over preceding text */
        td.flex-wysiwyg-value table {
            margin-top: 0;
            margin-bottom: 2px;
            width: 100%;
            border-collapse: collapse;
        }
        td.flex-wysiwyg-value table th,
        td.flex-wysiwyg-value table td {
            width: auto;
            text-align: start;
            text-transform: none;
            vertical-align: top;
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
                font-weight: bold;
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
            width: 16.66%;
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
            <thead>
            <tr class="spacer-row">
                <td colspan="6" style="height: 225px; border: none; padding: 0;"></td>
            </tr>
            <tr class="report-title-row">
                <th colspan="6">${extraData.bank_name}</th>
            </tr>
            <tr class="report-title-row">
                <th colspan="6">
                  ${formData.valueation_report_for_heading}
                </th>
            </tr>
            <tr class="general-details-row" data-first-page-only="true">
                <th colspan="6">${formData.general_details_heading}</th>
            </tr>
            <tr>
                <td style="width: 20%;">REF NO.</td>
                <td colspan="2">${formData.ref_no_year}/${formData.ref_no_bank}/${formData.state_name}/${formData.ref_no_code}/${formData.ref_no_month}${formData.ref_no_id
        }</td>
                <td style="text-transform: uppercase;">${formData.report_date_heading}:</td>
                <td colspan="2">${formData.report_date}</td>
            </tr>
            </thead>
            <tbody>
            <tr>
            <td>VALUER NAME:</td>
            <td colspan="2">${formData.valuer_name}</td>
            <td>${formData.valuer_name === "VALUETECH SOLUTIONS"
            ? "Licence No."
            : "SLA NO:"
        }</td>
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
        <tr>
            <td>REGISTRATION NO:</td>
            <td colspan="2">${formData.registration_no}</td>
            <td>REGISTRATION DATE:</td>
            <td colspan="2">${formData.registration_date === "00-00-0000"
            ? "NA"
            : formData.registration_date
        }</td>
        </tr>
        <tr>
            <td>REGISTERED LOCATION:</td>
            <td colspan="5">${formData.registered_location}</td>
        </tr>
        <tr>
            <td>PROPOSED OWNER SERIAL NO:</td>
            <td colspan="2">${formData.owner_serial_no}</td>
            <td>MANUFACTURE YEAR:</td>
            <td colspan="2">${formData.manufacture_year}</td>
        </tr>
        <tr>
            <td>ASSET MAKE:</td>
            <td colspan="2">${formData.asset_make}</td>
            <td>MODEL:</td>
            <td colspan="2">${formData.model}</td>
        </tr>
        <tr>
            <td>ENGINE NO./ DETAIL:</td>
            <td>${formData.engine_no_detail}</td>
            <td>CHASSIS NO:</td>
            <td>${formData.chassis_no}</td>
            <td>BODY TYPE:</td>
            <td>${formData.body_type}</td>
        </tr>
        <tr>
            <td>CHASSIS NO. & TYPE:</td>
            <td colspan="2">${formData.chassis_no_type || "N/A"}</td>
            <td>FUEL TYPE:</td>
            <td colspan="2">${formData.fuel_type || "N/A"}</td>
        </tr>
        <tr>
            <td>KILOMETER READING:</td>
            <td colspan="2">${formData.kilometer_reading}</td>
            <td>INVOICE NO. & DATE:</td>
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
            <td>GROSS VEHICLE WEIGTH:</td>
            <td colspan="2">${formData.gross_vehicle_weight}</td>
        </tr>
        <tr>
            <td>TYRE CONDITION:</td>
            <td colspan="5" style="padding: 0; margin: 0;">
                <div style="display: flex; width: 100%; height: 100%;">
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        FRONT ${formData.front_tyre_no} TYRE
                    </div>
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.front_tyre_condition}%
                    </div>
                    ${formData.middle_tyre_no
            ? `
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        MIDDLE ${formData.middle_tyre_no} TYRE
                    </div>
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.middle_tyre_condition}%
                    </div>
                    `
            : ""
        }
                    <div style="flex: 1; border-right: 1px solid #000; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        REAR ${formData.rear_tyre_no} TYRE
                    </div>
                    <div style="flex: 1; padding: 4px; text-align: center; font-size: 10.5px; text-transform: uppercase;">
                        ${formData.rear_tyre_condition}%
                    </div>
                </div>
            </td>
        </tr>
        <tr>
            <td>NO OF TYRES:</td>
            <td colspan="2">${formData.no_of_tyres} TYRES</td>
            <td>STEPNEY- YES/NO:</td>
            <td colspan="2">${formData.stepney}</td>
        </tr>
        <tr>
            <td>HORSE POWER:</td>
            <td>${formData.horse_power}</td>
            <td>MECHANICAL UNIT CONDITION:</td>
            <td>${formData.mechanical_unit_condition}</td>
            <td>CUBIC CAPACITY:</td>
            <td>${formData.cubic_capacity} CC</td>
        </tr>
        <tr>
            <td>SUSPENSION:</td>
            <td>${formData.suspension}</td>
            <td>SEATING CAPACITY:</td>
            <td>${formData.seating_capacity} PERSON (INCLUDING DRIVER)</td>
            <td>TOOL KIT AVAILABLE:</td>
            <td>${formData.tool_kit_available}</td>
        </tr>
        ${generateAdditionalRows(formData, "comments")}
        ${generateFlexibleFieldsForSection(
            formData.flexible_fields || [],
            "COMMENTS_ON_EQUIPMENT_AT_THE_TIME_OF_INSPECTION"
        )}
        <tr>
            <td>VEHICLE COLOUR:</td>
            <td colspan="2">${formData.vehicle_colour}</td>
            <td>COLOR CONDITION:</td>
            <td colspan="2">${formData.color_condition}</td>
        </tr>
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
            <th colspan="6">${formData.rc_permit_tax_fitness_insurance_heading
        }</th>
        </tr>
        <tr>
            <td>RC BOOK VERIFIED:</td>
            <td>${formData.rc_book_verified}</td>
            <td>INVOICE VERIFIED:</td>
            <td>${formData.invoice_verified}</td>
            <td>TAX UPTO:</td>
            <td>
                ${formData.tax_upto
            ? formData.tax_upto === "00-00-0000"
                ? "LTT"
                : formData.tax_upto
            : "NOT AVAILABLE"
        }
            </td>
        </tr>
        <tr>
            <td>PERMIT UPTO:</td>
            <td>
                ${formData.permit_upto
            ? formData.permit_upto === "00-00-0000"
                ? "LTT"
                : formData.permit_upto
            : "NOT AVAILABLE"
        }
            </td>
            <td>PERMIT TYPE:</td>
            <td>
                ${formData.permit_type ? formData.permit_type : "NOT AVAILABLE"}
            </td>
            <td>FITNESS UPTO:</td>
            <td>
                ${formData.fitness_upto
            ? formData.fitness_upto
            : "NOT AVAILABLE"
        }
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
            <td rowspan="2">PERIOD OF INSURANCE:</td>
            <td rowspan="2" colspan="2">
                ${formatPeriodOfInsurance(formData.period_of_insurance)}
            </td>
            <td>INSURED VALUE:</td>
            <td colspan="2">
                 ${formData.insured_value
            ? "RS." + formData.insured_value
            : "NOT AVAILABLE"
        }
            </td>
        </tr>
        <tr>
            <td>INSURANCE VERIFIED:</td>
            <td colspan="2">${formData.insurance_verified}</td>
        </tr>
        <tr>
            <th colspan="6">${formData.overall_feedback_heading}</th>
        </tr>
        <tr>
            <td>CURRENT INVOICE COST:</td>
            <td colspan="2">Rs. ${formData.current_invoice_cost}</td>
            <td>DEPRECIATION % & VALUE:</td>
            <td>${formData.depreciation}%</td>
            <td>Rs. ${formData.depreciation_value}</td>
        </tr>
        <tr>
            <td>APPRAISER VALUE:</td>
            <td colspan="2">Rs. ${formData.appraiser_value}</td>
            <td>FAIR MARKET VALUE:</td>
            <th colspan="2">Rs. ${formData.fair_market_value}</th>
        </tr>
        <tr class="photo-collage-row">
            <td>NO OF PHOTOGRAPH:</td>
            <td colspan="3">${formData.no_of_photograph} PHOTOS</td>
            <th rowspan="2" colspan="2">AMOUNT IN WORDS :- ${formData.amount_in_words
        }</th>
        </tr>
        <tr class="collage-row">
            <td>NO OF COLLAGE:</td>
            <td colspan="3">${formData.no_of_collage} COLLAGE</td>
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
            `The aforesaid ${extraData.cat} / ${extraData.subCat} ${extraData.childCat} inspected by us & found in ${formData.declaration} on the date of my inspection.This Report issued for ${formData.valuation_purpose} ${formData.valuation_purpose == "REPO PURPOSE" ? "(REPO)" : ""} of ${extraData.bank_name}, ${extraData.branch_name}, ${extraData.state_name} Only.`,
            ' style="text-transform: none;"'
        )}
        ${stackedSectionBlock(
            "DISCLAIMER:",
            `${formData.valuer_name} will not be held liable for any direct, indirect consequential or exemplary damages for any loss resulting from use of this report. The above valuation given based on submitted R.C. Book. We are not responsible for the genuineness of the vehicle documents. To give loan to the applicant is the responsibility of the finance company/bank. We are not responsible or concerned for the same.`,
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
            <td colspan="6" style="height: 48px;position: relative; text-align: center;">
              ${stampImageBase64
            ? `<img src="${stampImageBase64}" alt="stamp" style="position:absolute; left:50%; bottom: -5px; transform:translateX(calc(-50% - 250px)); height: 125px;  z-index:2; pointer-events:none;" />`
            : ""
        }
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
    generateCVReportHTML,
};
