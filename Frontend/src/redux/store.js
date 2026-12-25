import { configureStore } from "@reduxjs/toolkit";
import authReducer from "./reducers/authReducer";
import stateReducer from "./reducers/stateReducer";
import cityReducer from "./reducers/cityReducer";
import areaReducer from "./reducers/areaReducer";
import roleReducer from "./reducers/roleReducer";
import userReducer from "./reducers/userReducer";
import permissionReducer from "./reducers/permissionReducer";
import bankReducer from "./reducers/bankReducer";
import bankBranchReducer from "./reducers/bankBranchReducer";
import categoryReducer from "./reducers/categoryReducer";
import subcategoryReducer from "./reducers/subcategoryReducer";
import childCategoryReducer from "./reducers/childCategoryReducer";
import officerReducer from "./reducers/officerReducer";
import fieldVerifierReducer from "./reducers/fieldVerifierReducer";
import orderReducer from "./reducers/orderReducer";
import orderReportReducer from "./reducers/orderReportReducer";
import orderMediaDocumentsReducer from "./reducers/orderMediaDocumentsReducer";
import collageReducer from "./reducers/collageReducer";
import assetMakesReducer from "./reducers/assetMakesReducer";
import attendanceReducer from "./reducers/attendanceReducer";
import holidayReducer from "./reducers/holidayReducer";
import userLeaveReducer from "./reducers/userLeaveReducer";
import notificationReducer from "./reducers/notificationReducer";
import spreadsheetReducer from "./reducers/spreadsheetReducer";
import verifierOverviewReducer from "./reducers/verifierOverviewReducer";

const store = configureStore({
  reducer: {
    auth: authReducer,
    states: stateReducer,
    cities: cityReducer,
    areas: areaReducer,
    roles: roleReducer,
    users: userReducer,
    permission: permissionReducer,
    banks: bankReducer,
    branches: bankBranchReducer,
    categories: categoryReducer,
    subcategories: subcategoryReducer,
    childCategories: childCategoryReducer,
    officers: officerReducer,
    fieldVerifier: fieldVerifierReducer,
    orders: orderReducer,
    orderReports: orderReportReducer,
    orderMediaDocuments: orderMediaDocumentsReducer,
    collage: collageReducer,
    assetMakes: assetMakesReducer,
    attendance: attendanceReducer,
    holidays: holidayReducer,
    userLeaves: userLeaveReducer,
    notifications: notificationReducer,
    spreadsheets: spreadsheetReducer,
    verifierOverview: verifierOverviewReducer,
  },
});

export default store;
