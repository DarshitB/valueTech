import React, { useMemo } from "react";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function AppDatePickerHeader({
  date,
  changeYear,
  changeMonth,
  decreaseMonth,
  increaseMonth,
  yearOptions,
}) {
  return (
    <div className="dp-header">
      <button
        type="button"
        className="dp-nav dp-prev"
        onClick={decreaseMonth}
        aria-label="Previous Month"
      >
        ‹
      </button>
      <div className="dp-month-year">
        <select
          value={date.getFullYear()}
          onChange={(e) => changeYear(Number(e.target.value))}
          aria-label="Select year"
        >
          {yearOptions.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
        <select
          value={date.getMonth()}
          onChange={(e) => changeMonth(Number(e.target.value))}
          aria-label="Select month"
        >
          {MONTH_NAMES.map((month, idx) => (
            <option key={month} value={idx}>
              {month}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        className="dp-nav dp-next"
        onClick={increaseMonth}
        aria-label="Next Month"
      >
        ›
      </button>
    </div>
  );
}

function AppDatePicker({
  id,
  selected,
  onChange,
  placeholderText,
  className = "form-field",
  dateFormat = "d MMM yyyy",
}) {
  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const years = [];
    for (let y = currentYear - 10; y <= currentYear + 10; y += 1) {
      years.push(y);
    }
    return years;
  }, []);

  return (
    <DatePicker
      id={id}
      selected={selected}
      onChange={onChange}
      placeholderText={placeholderText}
      className={className}
      dateFormat={dateFormat}
      renderCustomHeader={(headerProps) => (
        <AppDatePickerHeader {...headerProps} yearOptions={yearOptions} />
      )}
      showMonthDropdown
      showYearDropdown
      dropdownMode="select"
      portalId="datepicker-portal"
      popperPlacement="bottom-start"
      popperClassName="attendance-date-picker-popper"
      calendarClassName="attendance-date-calendar"
      popperProps={{ strategy: "fixed" }}
    />
  );
}

export default AppDatePicker;
