import React, { useEffect, useRef, useState } from "react";
import Select from "react-select";
import { toast } from "react-toastify";
import { getLocationOptions } from "../api/fieldVerifier.api";

const PAGE_SIZE = 30;

const optionKey = (item) => `${item.city_id}:${item.area_id || ""}`;

const displayLabel = (item) => {
  const label = item.state_name
    ? `${item.state_name}, ${item.label}`
    : item.label;
  return item.inactive ? `${label} (inactive)` : label;
};

const toOption = (item) => ({
  value: optionKey(item),
  label: displayLabel(item),
  name: item.label, // without state, given back to the form
  city_id: item.city_id,
  area_id: item.area_id || null,
  state_name: item.state_name || null,
  inactive: !!item.inactive,
});

const LocationMultiSelect = ({ value, onChange, placeholder }) => {
  const [options, setOptions] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);
  const searchTimer = useRef(null);

  const load = async (nextPage, term, append) => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const res = await getLocationOptions({
        search: term,
        page: nextPage,
        limit: PAGE_SIZE,
      });
      if (id !== requestId.current) return;
      const items = (res.data?.items || []).map(toOption);
      setOptions((prev) => (append ? [...prev, ...items] : items));
      setHasMore(!!res.data?.has_more);
      setPage(nextPage);
    } catch {
      if (id !== requestId.current) return;
      toast.error("Failed to load locations.");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(1, "", false);
    return () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = (value || []).map(toOption);

  const handleInputChange = (input, meta) => {
    if (meta.action === "input-change") {
      setSearch(input);
      if (searchTimer.current) clearTimeout(searchTimer.current);
      searchTimer.current = setTimeout(() => {
        load(1, input, false);
      }, 300);
      return input;
    }
    // Selecting or closing must clear the typed search, otherwise the next open stays filtered.
    if (
      meta.action === "set-value" ||
      meta.action === "menu-close" ||
      meta.action === "input-blur"
    ) {
      if (searchTimer.current) clearTimeout(searchTimer.current);
      setSearch("");
      load(1, "", false);
      return "";
    }
    return input;
  };

  const handleChange = (nextSelected) => {
    const next = nextSelected || [];
    const prevKeys = new Set(selected.map((s) => s.value));
    const added = next.filter((item) => !prevKeys.has(item.value));

    const pickedArea = added.find((item) => item.area_id);
    if (
      pickedArea &&
      selected.some(
        (item) => !item.area_id && item.city_id === pickedArea.city_id
      )
    ) {
      toast.info("Whole city already selected");
      return;
    }

    const pickedCity = added.find((item) => !item.area_id);
    let kept = next;
    if (pickedCity) {
      const hadAreas = next.some(
        (item) => item.area_id && item.city_id === pickedCity.city_id
      );
      kept = next.filter(
        (item) => !(item.area_id && item.city_id === pickedCity.city_id)
      );
      if (hadAreas) {
        toast.info("Whole city selected. Areas of this city were removed.");
      }
    }

    onChange(
      kept.map((item) => ({
        city_id: item.city_id,
        area_id: item.area_id,
        state_name: item.state_name,
        label: item.name,
        inactive: item.inactive,
      }))
    );
  };

  return (
    <Select
      isMulti
      isSearchable
      isClearable
      filterOption={() => true}
      options={options}
      value={selected}
      onChange={handleChange}
      inputValue={search}
      onInputChange={handleInputChange}
      onMenuScrollToBottom={() => {
        if (!loading && hasMore) load(page + 1, search, true);
      }}
      isLoading={loading}
      placeholder={placeholder || "Select locations"}
      className="search-selector"
      menuPortalTarget={typeof document !== "undefined" ? document.body : null}
      menuPosition="fixed"
      styles={{ menuPortal: (base) => ({ ...base, zIndex: 9999 }) }}
      getOptionValue={(opt) => opt.value}
    />
  );
};

export default LocationMultiSelect;
