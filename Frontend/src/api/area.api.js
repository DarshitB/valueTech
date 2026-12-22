// API utility functions for Areas (third level: State > City > Area)
import axios from "./axios"; // Axios instance configured with base URL

const ENDPOINT = "/api/areas";

export const getAreasByCity = (cityId) =>
  axios.get(ENDPOINT, { params: { city_id: cityId } }); // Fetch all areas of a city
export const getAreaById = (id) => axios.get(`${ENDPOINT}/${id}`); // Get area by ID
export const createArea = (data) => axios.post(ENDPOINT, data); // Add new area
export const updateArea = (id, payload) =>
  axios.put(`${ENDPOINT}/${id}`, payload); // Update existing area (name only)
export const deleteArea = (id) => axios.delete(`${ENDPOINT}/${id}`); // Delete an area by ID
