import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import CustomDataTable from "../../components/CustomDataTable";
import AppDatePicker from "../../components/AppDatePicker";
import { fetchVerifierOverview } from "../../redux/reducers/verifierOverviewReducer";
import { usePageTitle } from "../../context/PageTitleContext";
import {
  dateOnlyToLocalDate,
  downloadOverviewExcel,
  getCurrentMonthRange,
  overviewRangeCache,
  toDateOnlyString,
} from "./overviewDates";
import "../../pages/dashboard/dashboard.scss";

const PAID_COLOR = "#198754";
const PENDING_COLOR = "#dc3545";
const PAID_BOX_COLOR = "#86efac";
const PENDING_BOX_COLOR = "#fca5a5";

function sumField(rows, key) {
  return rows.reduce((sum, row) => sum + Number(row[key] || 0), 0);
}

function SummaryBox({ label, value, color }) {
  return (
    <div className="col-xl-3 col-lg-6 col-md-6 col-sm-12 col-xs-12">
      <div className="padding-top-bottom">
        <div className="sneak-peek-card today-orders">
          <h3>{label}</h3>
          <p style={color ? { color } : undefined}>{value}</p>
        </div>
      </div>
    </div>
  );
}

function VerifierOverview() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { setTitle } = usePageTitle();
  const { list, loading } = useSelector((state) => state.verifierOverview);
  const [dateRange, setDateRange] = useState(() => {
    if (overviewRangeCache.from && overviewRangeCache.to) {
      return {
        from: dateOnlyToLocalDate(overviewRangeCache.from) || getCurrentMonthRange().from,
        to: dateOnlyToLocalDate(overviewRangeCache.to) || getCurrentMonthRange().to,
      };
    }
    return getCurrentMonthRange();
  });

  useEffect(() => {
    setTitle("Verifier Overview");
  }, [setTitle]);

  const from = toDateOnlyString(dateRange.from);
  const to = toDateOnlyString(dateRange.to);
  const rangeInvalid = Boolean(from && to && from > to);
  const boxRows = rangeInvalid || loading ? [] : list;
  const ordersCompleted = sumField(boxRows, "done");
  const totalPayable = sumField(boxRows, "total");
  const paidTotal = sumField(boxRows, "paid");
  const pendingTotal = sumField(boxRows, "pending");

  useEffect(() => {
    if (!from || !to || rangeInvalid) return;
    overviewRangeCache.from = from;
    overviewRangeCache.to = to;
    dispatch(fetchVerifierOverview({ from, to }));
  }, [dispatch, from, to, rangeInvalid]);

  const downloadExcel = () => {
    downloadOverviewExcel(
      `verifier_overview_${from}_to_${to}.xls`,
      ["Verifier", "Assigned", "Done", "Total km", "Extra", "Total amount", "Paid", "Pending", "Images"],
      list.map((row) => [
        row.name,
        row.assigned,
        row.done,
        row.km,
        row.extra,
        row.total,
        row.paid,
        row.pending,
        row.images,
      ])
    );
  };

  return (
    <div className="height-full-occupied attendance-container">
      <div className="dashboard-container-sneak-peek">
        <div className="left-part-of-sneak-peek">
          <div className="row">
            <SummaryBox label="Orders Completed" value={ordersCompleted} />
            <SummaryBox label="Total Payable" value={totalPayable} />
            <SummaryBox label="Paid" value={paidTotal} color={PAID_BOX_COLOR} />
            <SummaryBox label="Pending" value={pendingTotal} color={PENDING_BOX_COLOR} />
          </div>
        </div>
      </div>
      <div className="attendance-data-table">
        {rangeInvalid ? <p>From date cannot be after To date.</p> : null}
        {loading ? (
          <p>Loading...</p>
        ) : (
          <CustomDataTable showEntriesSelector={true} showFooter={true}>
            {{
              buttons: (
                <div className="add-action-buttons attendance-range-filter">
                  <label htmlFor="verifier_overview_from">From</label>
                  <AppDatePicker
                    id="verifier_overview_from"
                    selected={dateRange.from}
                    onChange={(date) => {
                      if (!date) return;
                      const next = new Date(date);
                      next.setHours(0, 0, 0, 0);
                      setDateRange((prev) => ({ ...prev, from: next }));
                    }}
                    placeholderText="From date"
                  />
                  <label htmlFor="verifier_overview_to">To</label>
                  <AppDatePicker
                    id="verifier_overview_to"
                    selected={dateRange.to}
                    onChange={(date) => {
                      if (!date) return;
                      const next = new Date(date);
                      next.setHours(0, 0, 0, 0);
                      setDateRange((prev) => ({ ...prev, to: next }));
                    }}
                    placeholderText="To date"
                  />
                  <button className="btn btn-excel" type="button" onClick={downloadExcel}>
                    Download Excel
                  </button>
                </div>
              ),
              header: (
                <tr>
                  <th>Verifier</th>
                  <th>Assigned</th>
                  <th>Done</th>
                  <th>Total km</th>
                  <th>Extra</th>
                  <th>Total amount</th>
                  <th>Paid</th>
                  <th>Pending</th>
                  <th>Images</th>
                </tr>
              ),
              rows: (rangeInvalid ? [] : list).map((row) => (
                <tr
                  key={row.id}
                  onClick={() => navigate(`/verifier-overview/${row.id}`)}
                  style={{ cursor: "pointer" }}
                >
                  <td>{row.name}</td>
                  <td>{row.assigned}</td>
                  <td>{row.done}</td>
                  <td>{row.km}</td>
                  <td>{row.extra}</td>
                  <td>{row.total}</td>
                  <td style={{ color: PAID_COLOR }}>{row.paid}</td>
                  <td style={{ color: PENDING_COLOR }}>{row.pending}</td>
                  <td>{row.images}</td>
                </tr>
              )),
            }}
          </CustomDataTable>
        )}
      </div>
    </div>
  );
}

export default VerifierOverview;
