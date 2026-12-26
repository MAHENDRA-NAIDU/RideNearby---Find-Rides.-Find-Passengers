import React, { useState, useEffect, useCallback } from 'react';
import {
  Route as RouteIcon,
  Plus,
  Trash2,
  Loader2,
  RefreshCw,
  AlertCircle,
  Navigation,
  Pencil,
} from 'lucide-react';
import { townService } from '../services/townService';
import { routeService } from '../services/routeService';
import { Town, Route } from '../types';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import Modal from '../components/common/Modal';
import Input from '../components/common/Input';

export const TownsPage: React.FC = () => {
  const [towns, setTowns] = useState<Town[]>([]);
  const [selectedTown, setSelectedTown] = useState<Town | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [isLoadingTowns, setIsLoadingTowns] = useState(false);
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Town Modal
  const [isCreateTownOpen, setIsCreateTownOpen] = useState(false);
  const [newTownName, setNewTownName] = useState('');
  const [newTownState, setNewTownState] = useState('Karnataka');
  const [newTownLng, setNewTownLng] = useState('');
  const [newTownLat, setNewTownLat] = useState('');
  const [isSubmittingTown, setIsSubmittingTown] = useState(false);
  const [townModalError, setTownModalError] = useState<string | null>(null);

  // Create Route Modal
  const [isCreateRouteOpen, setIsCreateRouteOpen] = useState(false);
  const [newRouteName, setNewRouteName] = useState('');
  const [newRouteDirections, setNewRouteDirections] = useState('OUTBOUND, INBOUND');
  const [startLng, setStartLng] = useState('');
  const [startLat, setStartLat] = useState('');
  const [endLng, setEndLng] = useState('');
  const [endLat, setEndLat] = useState('');
  const [isSubmittingRoute, setIsSubmittingRoute] = useState(false);
  const [routeModalError, setRouteModalError] = useState<string | null>(null);

  // Edit Route Modal
  const [isEditRouteOpen, setIsEditRouteOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<Route | null>(null);
  const [editRouteName, setEditRouteName] = useState('');
  const [editRouteDirections, setEditRouteDirections] = useState('');
  const [isSubmittingEditRoute, setIsSubmittingEditRoute] = useState(false);
  const [editRouteError, setEditRouteError] = useState<string | null>(null);

  const fetchTowns = useCallback(async () => {
    setIsLoadingTowns(true);
    setErrorMsg(null);
    try {
      const data = await townService.listTowns();
      setTowns(data);
      if (data.length > 0 && !selectedTown) {
        setSelectedTown(data[0]);
      }
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to load towns');
    } finally {
      setIsLoadingTowns(false);
    }
  }, [selectedTown]);

  const fetchTownRoutes = useCallback(async (townId: string) => {
    setIsLoadingRoutes(true);
    try {
      const routeList = await routeService.listTownRoutes(townId);
      setRoutes(routeList);
    } catch (err: any) {
      console.error('Failed to load routes:', err);
    } finally {
      setIsLoadingRoutes(false);
    }
  }, []);

  useEffect(() => {
    fetchTowns();
  }, [fetchTowns]);

  useEffect(() => {
    if (selectedTown) {
      fetchTownRoutes(selectedTown.id);
    }
  }, [selectedTown, fetchTownRoutes]);

  const handleCreateTown = async (e: React.FormEvent) => {
    e.preventDefault();
    setTownModalError(null);

    const lng = parseFloat(newTownLng);
    const lat = parseFloat(newTownLat);

    if (isNaN(lng) || isNaN(lat)) {
      setTownModalError('Please enter valid numeric longitude and latitude coordinates');
      return;
    }

    setIsSubmittingTown(true);
    try {
      const created = await townService.createTown({
        name: newTownName.trim(),
        state: newTownState.trim(),
        country: 'India',
        center: {
          type: 'Point',
          coordinates: [lng, lat],
        },
      });

      setIsCreateTownOpen(false);
      setNewTownName('');
      setNewTownLng('');
      setNewTownLat('');
      await fetchTowns();
      setSelectedTown(created);
    } catch (err: any) {
      setTownModalError(err?.response?.data?.message || err?.message || 'Failed to create town');
    } finally {
      setIsSubmittingTown(false);
    }
  };

  const handleDeactivateTown = async (townId: string) => {
    if (!window.confirm('Are you sure you want to deactivate this town? Active routes will also be stopped.')) {
      return;
    }
    try {
      await townService.deleteTown(townId);
      await fetchTowns();
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to deactivate town');
    }
  };

  const handleCreateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTown) return;
    setRouteModalError(null);

    const sLng = parseFloat(startLng);
    const sLat = parseFloat(startLat);
    const eLng = parseFloat(endLng);
    const eLat = parseFloat(endLat);

    if (isNaN(sLng) || isNaN(sLat) || isNaN(eLng) || isNaN(eLat)) {
      setRouteModalError('Please enter valid coordinates for start and end points');
      return;
    }

    const directions = newRouteDirections
      .split(',')
      .map((d) => d.trim().toUpperCase())
      .filter(Boolean);

    setIsSubmittingRoute(true);
    try {
      await routeService.createRoute({
        townId: selectedTown.id,
        name: newRouteName.trim(),
        geometry: {
          type: 'LineString',
          coordinates: [
            [sLng, sLat],
            [eLng, eLat],
          ],
        },
        directions,
      });

      setIsCreateRouteOpen(false);
      setNewRouteName('');
      setStartLng('');
      setStartLat('');
      setEndLng('');
      setEndLat('');
      fetchTownRoutes(selectedTown.id);
    } catch (err: any) {
      setRouteModalError(err?.response?.data?.message || err?.message || 'Failed to create route');
    } finally {
      setIsSubmittingRoute(false);
    }
  };

  const handleDeactivateRoute = async (routeId: string) => {
    if (!window.confirm('Are you sure you want to deactivate this corridor route?')) {
      return;
    }
    try {
      await routeService.deleteRoute(routeId);
      if (selectedTown) {
        fetchTownRoutes(selectedTown.id);
      }
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to deactivate route');
    }
  };

  const openEditRouteModal = (route: Route) => {
    setEditingRoute(route);
    setEditRouteName(route.name);
    setEditRouteDirections(route.directions.join(', '));
    setEditRouteError(null);
    setIsEditRouteOpen(true);
  };

  const handleUpdateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoute) return;
    setEditRouteError(null);
    setIsSubmittingEditRoute(true);
    try {
      const directionsArray = editRouteDirections
        .split(',')
        .map((d) => d.trim().toUpperCase())
        .filter(Boolean);

      await routeService.updateRoute(editingRoute.id, {
        name: editRouteName.trim(),
        directions: directionsArray.length > 0 ? directionsArray : undefined,
      });

      setIsEditRouteOpen(false);
      setEditingRoute(null);
      if (selectedTown) {
        fetchTownRoutes(selectedTown.id);
      }
    } catch (err: any) {
      setEditRouteError(err?.response?.data?.message || err?.message || 'Failed to update route');
    } finally {
      setIsSubmittingEditRoute(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-warmbrown-500/15">
        <div>
          <h1 className="font-serif text-3xl font-bold text-forest-900 tracking-tight">
            Towns & Corridors
          </h1>
          <p className="text-xs text-warmbrown-500 mt-1">
            Configure town operating limits and transit corridor lines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={fetchTowns}
            isLoading={isLoadingTowns}
            icon={<RefreshCw className={`w-3.5 h-3.5 ${isLoadingTowns ? 'animate-spin' : ''}`} />}
          >
            Refresh
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => {
              setIsCreateTownOpen(true);
              setTownModalError(null);
            }}
            icon={<Plus className="w-4 h-4" />}
          >
            Add Town
          </Button>
        </div>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs text-forest-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <p className="flex-1 text-[11px] text-warmbrown-500 font-medium">{errorMsg}</p>
        </div>
      )}

      {/* Towns & Routes 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Towns List */}
        <div className="bg-white rounded-2xl border border-warmbrown-500/15 shadow-sm p-5 space-y-4 lg:col-span-1">
          <div className="flex items-center justify-between pb-3 border-b border-warmbrown-500/10">
            <h2 className="font-serif text-lg font-bold text-forest-900">Operational Towns</h2>
            <Badge variant="forest" size="sm">
              {towns.length} Active
            </Badge>
          </div>

          {isLoadingTowns ? (
            <div className="py-8 text-center text-xs text-warmbrown-500">
              <Loader2 className="w-5 h-5 mx-auto animate-spin mb-2" />
              Loading towns...
            </div>
          ) : towns.length === 0 ? (
            <div className="py-8 text-center text-xs text-warmbrown-500">
              No towns found. Click Add Town above to configure one.
            </div>
          ) : (
            <div className="space-y-2">
              {towns.map((town) => {
                const isSelected = selectedTown?.id === town.id;
                return (
                  <div
                    key={town.id}
                    onClick={() => setSelectedTown(town)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer space-y-1.5 ${
                      isSelected
                        ? 'bg-cream-100/90 border-forest-900 shadow-sm'
                        : 'bg-white border-warmbrown-500/15 hover:border-forest-900/40 hover:bg-cream-50/50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-forest-900">{town.name}</span>
                      <Badge variant={town.isActive ? 'olive' : 'cream'} size="sm" dot>
                        {town.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </div>

                    <p className="text-[11px] text-warmbrown-500 font-medium">
                      {town.state}, {town.country}
                    </p>

                    <div className="flex items-center justify-between pt-1 text-[10px] text-warmbrown-500/80 font-mono">
                      <span>
                        [{town.center.coordinates[0].toFixed(4)}, {town.center.coordinates[1].toFixed(4)}]
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeactivateTown(town.id);
                        }}
                        className="text-cherry-600 hover:text-cherry-800 p-1 font-sans"
                        title="Deactivate town"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Routes for Selected Town */}
        <div className="bg-white rounded-2xl border border-warmbrown-500/15 shadow-sm p-6 space-y-5 lg:col-span-2">
          {selectedTown ? (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-warmbrown-500/10">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-serif text-xl font-bold text-forest-900">
                      {selectedTown.name} Transit Corridors
                    </h2>
                    <Badge variant="olive" size="sm">
                      {routes.length} Corridors
                    </Badge>
                  </div>
                  <p className="text-xs text-warmbrown-500 mt-0.5">
                    Defined routes along which drivers navigate and match with waiting pins.
                  </p>
                </div>

                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    setIsCreateRouteOpen(true);
                    setRouteModalError(null);
                    // Pre-fill approximate start coords with town center
                    setStartLng(selectedTown.center.coordinates[0].toString());
                    setStartLat(selectedTown.center.coordinates[1].toString());
                  }}
                  icon={<Plus className="w-4 h-4" />}
                >
                  Add Corridor Route
                </Button>
              </div>

              {isLoadingRoutes ? (
                <div className="py-12 text-center text-xs text-warmbrown-500">
                  <Loader2 className="w-5 h-5 mx-auto animate-spin mb-2" />
                  Loading routes for {selectedTown.name}...
                </div>
              ) : routes.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <RouteIcon className="w-8 h-8 text-warmbrown-500/50 mx-auto" />
                  <p className="text-xs font-semibold text-forest-900">No routes configured yet</p>
                  <p className="text-[11px] text-warmbrown-500">
                    Add transit corridor routes so drivers can select active lines when on duty.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {routes.map((route) => (
                    <div
                      key={route.id}
                      className="p-4 rounded-xl border border-warmbrown-500/15 bg-cream-50/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <RouteIcon className="w-4 h-4 text-forest-900 shrink-0" />
                          <h3 className="font-bold text-forest-900 text-sm">{route.name}</h3>
                          <Badge variant={route.isActive ? 'olive' : 'cream'} size="sm" dot>
                            {route.isActive ? 'Active' : 'Inactive'}
                          </Badge>
                        </div>

                        <div className="flex items-center gap-2 text-[11px] text-warmbrown-500 font-medium pl-6">
                          <Navigation className="w-3 h-3 rotate-45" />
                          <span>Directions: {route.directions.join(', ')}</span>
                          <span className="text-warmbrown-500/40">•</span>
                          <span>{route.geometry.coordinates.length} waypoints</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center">
                        <Button
                          variant="secondary"
                          size="sm"
                          className="text-xs"
                          onClick={() => openEditRouteModal(route)}
                          icon={<Pencil className="w-3.5 h-3.5" />}
                        >
                          Edit
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="text-cherry-600 hover:bg-cherry-500/10 border-cherry-500/30 text-xs"
                          onClick={() => handleDeactivateRoute(route.id)}
                          icon={<Trash2 className="w-3.5 h-3.5" />}
                        >
                          Deactivate
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="py-16 text-center text-xs text-warmbrown-500">
              Select an operational town from the left panel to inspect its transit corridors.
            </div>
          )}
        </div>
      </div>

      {/* Modal: Add Town */}
      <Modal
        isOpen={isCreateTownOpen}
        onClose={() => setIsCreateTownOpen(false)}
        title="Add Operational Town"
        subtitle="Configure a new municipality with geographic center coordinates"
        maxWidth="md"
      >
        <form onSubmit={handleCreateTown} className="space-y-4 text-xs">
          {townModalError && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-forest-900 font-medium">
              {townModalError}
            </div>
          )}

          <Input
            label="Town / City Name"
            value={newTownName}
            onChange={(e) => setNewTownName(e.target.value)}
            placeholder="e.g. Mangalore"
            required
          />

          <Input
            label="State"
            value={newTownState}
            onChange={(e) => setNewTownState(e.target.value)}
            placeholder="Karnataka"
            required
          />

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Center Longitude"
              type="number"
              step="any"
              value={newTownLng}
              onChange={(e) => setNewTownLng(e.target.value)}
              placeholder="74.7421"
              required
            />
            <Input
              label="Center Latitude"
              type="number"
              step="any"
              value={newTownLat}
              onChange={(e) => setNewTownLat(e.target.value)}
              placeholder="13.3409"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-warmbrown-500/10">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateTownOpen(false)}
              disabled={isSubmittingTown}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmittingTown}
            >
              Create Town
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Corridor Route */}
      <Modal
        isOpen={isCreateRouteOpen}
        onClose={() => setIsCreateRouteOpen(false)}
        title={`Add Route for ${selectedTown?.name || 'Town'}`}
        subtitle="Configure corridor name and start/end coordinates"
        maxWidth="md"
      >
        <form onSubmit={handleCreateRoute} className="space-y-4 text-xs">
          {routeModalError && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-forest-900 font-medium">
              {routeModalError}
            </div>
          )}

          <Input
            label="Corridor Route Name"
            value={newRouteName}
            onChange={(e) => setNewRouteName(e.target.value)}
            placeholder="e.g. City Bus Stand to Malpe Beach"
            required
          />

          <Input
            label="Supported Directions (comma separated)"
            value={newRouteDirections}
            onChange={(e) => setNewRouteDirections(e.target.value)}
            placeholder="OUTBOUND, INBOUND"
            required
          />

          <div className="p-3 rounded-xl bg-cream-100/60 border border-warmbrown-500/15 space-y-2">
            <span className="font-semibold text-forest-900 block">Start Point [Lng, Lat]</span>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-warmbrown-500/25 text-xs text-forest-900"
                placeholder="Start Lng (e.g. 74.7421)"
                value={startLng}
                onChange={(e) => setStartLng(e.target.value)}
                required
              />
              <input
                type="number"
                step="any"
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-warmbrown-500/25 text-xs text-forest-900"
                placeholder="Start Lat (e.g. 13.3409)"
                value={startLat}
                onChange={(e) => setStartLat(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-cream-100/60 border border-warmbrown-500/15 space-y-2">
            <span className="font-semibold text-forest-900 block">End Point [Lng, Lat]</span>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="any"
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-warmbrown-500/25 text-xs text-forest-900"
                placeholder="End Lng (e.g. 74.7865)"
                value={endLng}
                onChange={(e) => setEndLng(e.target.value)}
                required
              />
              <input
                type="number"
                step="any"
                className="w-full px-3 py-1.5 rounded-lg bg-white border border-warmbrown-500/25 text-xs text-forest-900"
                placeholder="End Lat (e.g. 13.3525)"
                value={endLat}
                onChange={(e) => setEndLat(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-warmbrown-500/10">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateRouteOpen(false)}
              disabled={isSubmittingRoute}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmittingRoute}
            >
              Create Corridor
            </Button>
          </div>
        </form>
      </Modal>
      {/* Modal: Edit Route */}
      <Modal
        isOpen={isEditRouteOpen}
        onClose={() => setIsEditRouteOpen(false)}
        title="Edit Transit Corridor Route"
        subtitle={editingRoute ? `Update corridor configuration for ${editingRoute.name}` : ''}
        maxWidth="md"
      >
        <form onSubmit={handleUpdateRoute} className="space-y-4 text-xs">
          {editRouteError && (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-[11px] text-forest-900 font-medium">
              {editRouteError}
            </div>
          )}

          <Input
            label="Route / Corridor Name"
            value={editRouteName}
            onChange={(e) => setEditRouteName(e.target.value)}
            placeholder="e.g. Manipal - Udupi Express Corridor"
            required
          />

          <Input
            label="Supported Directions (comma separated)"
            value={editRouteDirections}
            onChange={(e) => setEditRouteDirections(e.target.value)}
            placeholder="OUTBOUND, INBOUND"
            required
          />

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-warmbrown-500/10">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsEditRouteOpen(false)}
              disabled={isSubmittingEditRoute}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              isLoading={isSubmittingEditRoute}
            >
              Save Changes
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default TownsPage;
