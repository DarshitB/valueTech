import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as verifierOverviewApi from "../../api/verifierOverview.api";

export const fetchVerifierOverview = createAsyncThunk(
  "verifierOverview/fetchList",
  async (params, { rejectWithValue }) => {
    try {
      const res = await verifierOverviewApi.getVerifierOverview(params);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

export const fetchVerifierOverviewDetail = createAsyncThunk(
  "verifierOverview/fetchDetail",
  async ({ id, params }, { rejectWithValue }) => {
    try {
      const res = await verifierOverviewApi.getVerifierOverviewDetail(id, params);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

const verifierOverviewSlice = createSlice({
  name: "verifierOverview",
  initialState: {
    list: [],
    detail: null,
    loading: false,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchVerifierOverview.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchVerifierOverview.fulfilled, (state, action) => {
        state.loading = false;
        state.list = Array.isArray(action.payload) ? action.payload : [];
      })
      .addCase(fetchVerifierOverview.rejected, (state) => {
        state.loading = false;
        state.list = [];
      })
      .addCase(fetchVerifierOverviewDetail.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchVerifierOverviewDetail.fulfilled, (state, action) => {
        state.loading = false;
        state.detail = action.payload || null;
      })
      .addCase(fetchVerifierOverviewDetail.rejected, (state) => {
        state.loading = false;
        state.detail = null;
      });
  },
});

export default verifierOverviewSlice.reducer;
