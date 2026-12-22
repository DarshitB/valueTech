import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import * as areaApi from "../../api/area.api";
import { toast } from "react-toastify";

// Fetch all areas of one city
export const fetchAreasByCity = createAsyncThunk(
  "areas/fetchByCity",
  async (cityId, { rejectWithValue }) => {
    try {
      const res = await areaApi.getAreasByCity(cityId);
      return { cityId: Number(cityId), areas: res.data };
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

// Add new area
export const addArea = createAsyncThunk(
  "areas/add",
  async (data, { rejectWithValue }) => {
    try {
      const res = await areaApi.createArea(data);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

// Edit area (name only)
export const editArea = createAsyncThunk(
  "areas/edit",
  async ({ id, data }, { rejectWithValue }) => {
    try {
      const res = await areaApi.updateArea(id, data);
      return res.data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

// Delete area
export const removeArea = createAsyncThunk(
  "areas/delete",
  async (id, { rejectWithValue }) => {
    try {
      await areaApi.deleteArea(id);
      return id;
    } catch (err) {
      return rejectWithValue(err.response?.data?.message || err.message);
    }
  }
);

const initialState = {
  list: [],
  cityId: null, // the city the list belongs to
  loading: false,
  error: null,
};

const areaSlice = createSlice({
  name: "areas",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      // Fetch by city: clear the old list first so another city's areas never flash
      .addCase(fetchAreasByCity.pending, (state, action) => {
        state.list = [];
        state.cityId = Number(action.meta.arg);
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchAreasByCity.fulfilled, (state, action) => {
        // ignore a late response for a city we already left
        if (action.payload.cityId === state.cityId) {
          state.list = action.payload.areas;
        }
        state.loading = false;
      })
      .addCase(fetchAreasByCity.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || action.error.message;
        toast.error(`Failed to fetch areas: ${state.error}`);
      })

      // Add
      .addCase(addArea.fulfilled, (state, action) => {
        if (action.payload.city_id === state.cityId) {
          state.list.push(action.payload);
        }
        toast.success("Area added successfully");
      })
      .addCase(addArea.rejected, (state, action) => {
        toast.error(`Failed to add area: ${action.payload}`);
      })

      // Edit
      .addCase(editArea.fulfilled, (state, action) => {
        const index = state.list.findIndex((a) => a.id === action.payload.id);
        if (index !== -1) {
          state.list[index] = action.payload;
        }
        toast.success("Area updated successfully");
      })
      .addCase(editArea.rejected, (state, action) => {
        toast.error(`Failed to update area: ${action.payload}`);
      })

      // Delete
      .addCase(removeArea.fulfilled, (state, action) => {
        state.list = state.list.filter((a) => a.id !== action.payload);
        toast.success("Area deleted successfully");
      })
      .addCase(removeArea.rejected, (state, action) => {
        toast.error(`Failed to delete area: ${action.payload}`);
      });
  },
});

export default areaSlice.reducer;
