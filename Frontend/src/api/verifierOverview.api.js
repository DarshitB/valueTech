import axios from "./axios";

const ENDPOINT = "/api/verifier-overview";

export const getVerifierOverview = (params) => axios.get(ENDPOINT, { params });
export const getVerifierOverviewDetail = (id, params) =>
  axios.get(`${ENDPOINT}/${id}`, { params });
