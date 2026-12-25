import React, { useEffect, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import CustomDataTable from "../../components/CustomDataTable";
import AppDatePicker from "../../components/AppDatePicker";
import { fetchVerifierOverviewDetail } from "../../redux/reducers/verifierOverviewReducer";
import { usePageTitle } from "../../context/PageTitleContext";
import {
  dateOnlyToLocalDate,
  downloadOverviewExcel,
  getCurrentMonthRange,
  overviewRangeCache,
  toDateOnlyString,
} from "./overviewDates";
import "../../pages/dashboard/dashboard.scss";

function sumField(rows, key) {
  return rows.reduce((sum, row) => sum + Number(row[key] || 0), 0);
}

function SummaryBox({ label, value }) {
  return (
    <div className="col-xl-4 col-lg-4 col-md-6 col-sm-12 col-xs-12">
      <div className="padding-top-bottom">
        <div className="sneak-peek-card today-orders">
          <h3>{label}</h3>
          <p>{value}</p>
        </div>
      </div>
    </div>
  );
}

function VerifierOverviewDetail() {
  const { id } = useParams();
  const dispatch = useDispatch();
  const { setTitle } = usePageTitle();
  const { detail, loading } = useSelector((state) => state.verifierOverview);
  const [dateRange, setDateRange] = useState(() => {
    if (overviewRangeCache.from && overviewRangeCache.to) {
      return {
        from: dateOnlyToLocalDate(overviewRangeCache.from) || getCurrentMonthRange().from,
        to: dateOnlyToLocalDate(overviewRangeCache.to) || getCurrentMonthRange().to,
      };
    }
    return getCurrentMonthRange();
  });

  const from = toDateOnlyString(dateRange.from);
  const to = toDateOnlyString(dateRange.to);
  const rangeInvalid = Boolean(from && to && from > to);
  const rows = detail?.rows || [];
  const boxRows = rangeInvalid || loading ? [] : rows;
  const ordersCompleted = sumField(boxRows, "done");
  const totalKm = sumField(boxRows, "km");
  const totalPayable = sumField(boxRows, "total");

  useEffect(() => {
    const applyTitle = () => {
      setTitle(
        <>
          <Link to="/verifier-overview" className="text-blue-600 hover:underline">
            Verifier Overview
          </Link>{" "}
          &gt; {detail?.name || id}
        </>
      );
    };
    const timer = setTimeout(applyTitle, 0);
    return () => clearTimeout(timer);
  }, [setTitle, detail?.name, id]);

  useEffect(() => {
    if (!id || !from || !to || rangeInvalid) return;
    overviewRangeCache.from = from;
    overviewRangeCache.to = to;
    dispatch(fetchVerifierOverviewDetail({ id, params: { from, to } }));
  }, [dispatch, id, from, to, rangeInvalid]);

  const downloadExcel = () => {
    downloadOverviewExcel(
      `verifier_overview_${detail?.name || id}_${from}_to_${to}.xls`,
      ["Date", "Assigned", "Done", "Km", "Extra", "Total", "Images"],
      rows.map((row) => [
        row.date,
        row.assigned,
        row.done,
        row.km,
        row.extra,
        row.total,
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
            <SummaryBox label="Total km" value={totalKm} />
            <SummaryBox label="Total Payable" value={totalPayable} />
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
                  <label htmlFor="verifier_overview_detail_from">From</label>
                  <AppDatePicker
                    id="verifier_overview_detail_from"
                    selected={dateRange.from}
                    onChange={(date) => {
                      if (!date) return;
                      const next = new Date(date);
                      next.setHours(0, 0, 0, 0);
                      setDateRange((prev) => ({ ...prev, from: next }));
                    }}
                  />
                  <label htmlFor="verifier_overview_detail_to">To</label>
                  <AppDatePicker
                    id="verifier_overview_detail_to"
                    selected={dateRange.to}
                    onChange={(date) => {
                      if (!date) return;
                      const next = new Date(date);
                      next.setHours(0, 0, 0, 0);
                      setDateRange((prev) => ({ ...prev, to: next }));
                    }}
                  />
                  <button className="btn btn-excel" type="button" onClick={downloadExcel}>
                    Download Excel
                  </button>
                </div>
              ),
              header: (
                <tr>
                  <th>Date</th>
                  <th>Assigned</th>
                  <th>Done</th>
                  <th>Km</th>
                  <th>Extra</th>
                  <th>Total</th>
                  <th>Images</th>
                </tr>
              ),
              rows: (rangeInvalid ? [] : rows).map((row) => (
                <tr key={row.date}>
                  <td>{row.date}</td>
                  <td>{row.assigned}</td>
                  <td>{row.done}</td>
                  <td>{row.km}</td>
                  <td>{row.extra}</td>
                  <td>{row.total}</td>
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

export default VerifierOverviewDetail;
