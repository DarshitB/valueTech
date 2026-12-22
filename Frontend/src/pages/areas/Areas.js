import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { Link, useParams } from "react-router-dom";
import {
  fetchAreasByCity,
  addArea,
  editArea,
  removeArea,
} from "../../redux/reducers/areaReducer";
import * as cityApi from "../../api/city.api";
import CustomDataTable from "../../components/CustomDataTable";
import { DeleteIcon, EditIcon } from "../../components/icons";
import ConfirmationModal from "../../components/ConfirmationModal";
import FormModel from "../../components/FormModel";
import { selectPermissions } from "../../redux/selectors/authSelectors";
import { hasPermission } from "../../utils/permissionUtils";
import { usePageTitle } from "../../context/PageTitleContext";

// Long names (full addresses) must wrap and not break the table layout
const wrapCellStyle = { whiteSpace: "normal", wordBreak: "break-word" };

// The confirmation message is rendered as HTML, so escape the user-entered name
const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

function Areas() {
  const { stateId, cityId } = useParams();
  const { setTitle } = usePageTitle();
  const dispatch = useDispatch();

  const allowedPermissions = useSelector(selectPermissions);
  const { list: areas, loading } = useSelector((state) => state.areas);

  // city lookup: undefined = loading, null = failed (see cityError)
  const [city, setCity] = useState(undefined);
  const [cityError, setCityError] = useState("");

  // Add
  const [newAreaName, setNewAreaName] = useState("");
  const addingRef = useRef(false); // stops a double click sending two requests

  // Edit
  const [showEditModal, setShowEditModal] = useState(false);
  const [editAreaId, setEditAreaId] = useState(null);
  const [editAreaName, setEditAreaName] = useState("");
  const editingRef = useRef(false);

  // Delete
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState(null);

  // Load the city (also gives the state for the breadcrumb)
  useEffect(() => {
    let cancelled = false;
    setCity(undefined);
    setCityError("");
    cityApi
      .getCityById(cityId)
      .then((res) => {
        if (!cancelled) setCity(res.data);
      })
      .catch((err) => {
        if (cancelled) return;
        setCityError(
          err.response?.status === 404
            ? "City not found."
            : "Could not load the city. Please try again."
        );
        setCity(null);
      });
    return () => {
      cancelled = true;
    };
  }, [cityId]);

  // Load areas of this city (the reducer clears the old list first)
  useEffect(() => {
    dispatch(fetchAreasByCity(cityId));
    // switching city: drop typed text and any open dialog from the previous city
    setNewAreaName("");
    setShowEditModal(false);
    setEditAreaId(null);
    setEditAreaName("");
    setConfirmDeleteId(null);
  }, [dispatch, cityId]);

  // Breadcrumb: States > STATE > CITY
  useLayoutEffect(() => {
    if (city) {
      setTitle(
        <>
          <Link to="/states" className="text-blue-600 hover:underline">
            States
          </Link>{" "}
          &gt;{" "}
          <Link
            to={`/states/${city.state_id}/cities`}
            className="text-blue-600 hover:underline"
          >
            {city.state_name}
          </Link>{" "}
          &gt; {city.name}
        </>
      );
    }
    return () => setTitle("");
  }, [city, setTitle]);

  const handleAdd = async () => {
    if (!newAreaName.trim() || addingRef.current) return;
    addingRef.current = true;
    try {
      const action = await dispatch(
        addArea({ name: newAreaName, city_id: parseInt(cityId) })
      );
      if (action.type.endsWith("fulfilled")) setNewAreaName("");
    } finally {
      addingRef.current = false;
    }
  };

  const openEditModal = (id, name) => {
    setEditAreaId(id);
    setEditAreaName(name);
    setShowEditModal(true);
  };

  const handleEditSubmit = async () => {
    if (!editAreaName.trim() || editingRef.current) return;
    editingRef.current = true;
    try {
      const action = await dispatch(
        editArea({ id: editAreaId, data: { name: editAreaName } })
      );
      if (action.type.endsWith("fulfilled")) {
        setShowEditModal(false);
        setEditAreaId(null);
        setEditAreaName("");
      }
    } finally {
      editingRef.current = false;
    }
  };

  const confirmDelete = (id, name) => {
    setConfirmDeleteId(id);
    setConfirmDeleteName(name);
  };

  const handleConfirmDelete = () => {
    dispatch(removeArea(confirmDeleteId));
    setConfirmDeleteId(null);
  };

  // City not found (bad URL, or city was deleted) or failed to load
  if (city === null) {
    return (
      <div className="height-full-occupied city-data-container">
        <p>{cityError || "City not found."}</p>
        <Link to="/states" className="text-blue-600 hover:underline">
          Back to States
        </Link>
      </div>
    );
  }

  return (
    <div className="height-full-occupied city-data-container">
      {loading || city === undefined ? (
        <p>Loading...</p>
      ) : (
        <CustomDataTable>
          {{
            buttons: (
              <div className="add-action-buttons">
                {hasPermission(allowedPermissions, "add_areas") && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleAdd();
                    }}
                    className="add-action-buttons"
                  >
                    <input
                      type="text"
                      className="input-filed"
                      placeholder="Add area"
                      value={newAreaName}
                      onChange={(e) =>
                        setNewAreaName(e.target.value.toUpperCase())
                      }
                    />
                    <button className="btn" type="submit">
                      Add Area
                    </button>
                  </form>
                )}
              </div>
            ),

            header: (
              <tr>
                <th style={{ width: "55px" }}>ID</th>
                <th>Name</th>
                <th style={{ width: "150px" }}>Created By</th>
                <th>Updated By</th>
                <th style={{ width: "200px", textAlign: "center" }}>Action</th>
              </tr>
            ),

            rows: areas.map((item, index) => (
              <tr key={item.id}>
                <td className="sequential-number">{index + 1}</td>
                <td style={wrapCellStyle}>{item.name}</td>
                <td>{item.created_by}</td>
                <td>{item.updated_by || "-"}</td>
                <td style={{ textAlign: "center" }}>
                  {hasPermission(allowedPermissions, "edit_areas") && (
                    <button
                      className="action-icons"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditModal(item.id, item.name);
                      }}
                    >
                      <EditIcon />
                    </button>
                  )}
                  {hasPermission(allowedPermissions, "delete_areas") && (
                    <button
                      className="action-icons"
                      onClick={(e) => {
                        e.stopPropagation();
                        confirmDelete(item.id, item.name);
                      }}
                    >
                      <DeleteIcon />
                    </button>
                  )}
                </td>
              </tr>
            )),
          }}
        </CustomDataTable>
      )}

      {/* Edit Modal */}
      {showEditModal && (
        <FormModel>
          {{
            title: "Edit Area",
            body: (
              <form
                className="body-form-box"
                onSubmit={(e) => {
                  e.preventDefault();
                  handleEditSubmit();
                }}
              >
                <div className="body-form-box">
                  <div className="form-group">
                    <label htmlFor="area_input">Area</label>
                    <input
                      type="text"
                      className="form-field"
                      id="area_input"
                      value={editAreaName}
                      onChange={(e) =>
                        setEditAreaName(e.target.value.toUpperCase())
                      }
                    />
                  </div>
                  <div className="form-buttons">
                    <button className="submit-button" type="submit">
                      Save
                    </button>
                  </div>
                </div>
              </form>
            ),
            onClose: () => {
              setShowEditModal(false);
              setEditAreaId(null);
              setEditAreaName("");
            },
          }}
        </FormModel>
      )}

      {/* Delete Modal */}
      {confirmDeleteId && (
        <ConfirmationModal
          title="Confirm Deletion"
          message={`Are you sure you want to delete <span class="danger">${escapeHtml(confirmDeleteName)}</span>?`}
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDeleteId(null)}
        />
      )}
    </div>
  );
}

export default Areas;
