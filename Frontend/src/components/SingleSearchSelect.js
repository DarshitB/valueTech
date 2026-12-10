import React from "react";
import Select from "react-select";

/**
 * 🔽 A reusable searchable select dropdown component (single or multi)
 * @param {Array} options - Array of { value, label } items
 * @param {any|Array} value - Selected value(s): a value or array of values
 * @param {Function} onChange - Callback with selected value(s)
 * @param {String} placeholder - Placeholder text
 * @param {Boolean} isMulti - If true, enables multiple selection
 * @param {Boolean} required - If true, marks field as required
 * @param {Boolean} disabled - If true, disables the select component
 */
const SingleSearchSelect = ({
  options,
  value,
  onChange,
  placeholder,
  isMulti = false,
  required = false,
  disabled = false,
  className,
  styles,
  menuPortalTarget,
  menuPosition,
}) => {
  // Handle selected value(s).
  // Always compare as strings so number/string id mismatches do not blank the UI.
  const selected = isMulti
    ? options.filter((opt) =>
        (value || []).some((v) => String(v) === String(opt.value))
      )
    : options.find((opt) => String(opt.value) === String(value)) || null;

  // Robust search: trim + case-insensitive match on label (and value as fallback).
  // Avoids "sometimes not searchable" when labels have odd spacing/casing.
  const filterOption = (option, rawInput) => {
    const input = String(rawInput || "").trim().toLowerCase();
    if (!input) return true;
    const label = String(option?.label ?? "").toLowerCase();
    const optionValue = String(option?.value ?? "").toLowerCase();
    return label.includes(input) || optionValue.includes(input);
  };

  return (
    <Select
      options={options}
      value={selected}
      onChange={(selectedOption) => {
        if (isMulti) {
          // For multi-select, send an array of values
          onChange(selectedOption ? selectedOption.map((opt) => opt.value) : []);
        } else {
          // For single-select, send a single value or null
          onChange(selectedOption ? selectedOption.value : null);
        }
      }}
      isSearchable
      isClearable
      isMulti={isMulti}
      filterOption={filterOption}
      placeholder={placeholder || "Select an option..."}
      required={required}
      isDisabled={disabled}
      className={className}
      styles={styles}
      menuPortalTarget={menuPortalTarget}
      menuPosition={menuPosition}
    />
  );
};

export default SingleSearchSelect;