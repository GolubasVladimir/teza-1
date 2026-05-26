import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Package, Clock, Truck, CheckCircle, XCircle, Eye,
  Mail, MapPin, Send, Loader2, ShoppingCart, DollarSign, Phone, Search, X
} from 'lucide-react';
import { formatPrice } from '@/lib/currency';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { supabase } from '@/integrations/supabase/client';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { useAdminPurchaseOrders, PurchaseOrderWithParsed } from '@/hooks/useAdminPurchaseOrders';
import { useOrderUnits, useSetOrderImei } from '@/hooks/useOrderUnits';
import { toast } from 'sonner';

const statusConfig: Record<string, { icon: typeof Clock; color: string; bg: string; label: string }> = {
  pending: { icon: Clock, color: 'text-amber-600', bg: 'bg-amber-100', label: 'În așteptare' },
  paid: { icon: DollarSign, color: 'text-emerald-600', bg: 'bg-emerald-100', label: 'Plătit' },
  processing: { icon: Package, color: 'text-blue-600', bg: 'bg-blue-100', label: 'În procesare' },
  shipped: { icon: Truck, color: 'text-purple-600', bg: 'bg-purple-100', label: 'Expediat' },
  delivered: { icon: CheckCircle, color: 'text-primary', bg: 'bg-primary/10', label: 'Livrat' },
  cancelled: { icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10', label: 'Anulat' },
  return_pending: { icon: Clock, color: 'text-amber-600', bg: 'bg-amber-100', label: 'Retur în așteptare' },
  returned: { icon: XCircle, color: 'text-emerald-600', bg: 'bg-emerald-100', label: 'Returnat' },
};

const statusOrder = ['pending', 'paid', 'processing', 'shipped', 'delivered'];

const PurchaseOrderManagement = () => {
  const { orders, stats, isLoading, updateOrder, isUpdating } = useAdminPurchaseOrders();
  const [selectedOrder, setSelectedOrder] = useState<PurchaseOrderWithParsed | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [imeiMatchedOrderIds, setImeiMatchedOrderIds] = useState<Set<string> | null>(null);
  const [trackingNumber, setTrackingNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [sendNotification, setSendNotification] = useState(true);
  const [imeiInputs, setImeiInputs] = useState<string[]>([]);
  const { data: orderUnits = [] } = useOrderUnits(selectedOrder?.id);
  const setOrderImei = useSetOrderImei();

  // Cauta IMEI in order_units cand termenul are >=4 cifre
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || !/^\d{4,}$/.test(q)) {
      setImeiMatchedOrderIds(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from('order_units')
        .select('order_id, imei')
        .ilike('imei', `%${q}%`);
      if (cancelled) return;
      setImeiMatchedOrderIds(new Set((data || []).map((u) => u.order_id)));
    })();
    return () => { cancelled = true; };
  }, [searchQuery]);

  // Sync IMEI inputs when order opens / units load
  const refreshImeiInputs = () => {
    if (!selectedOrder) return;
    const totalQty = selectedOrder.items.reduce((s, it) => s + (it.quantity || 1), 0);
    const existing = orderUnits.map((u) => u.imei || '').filter(Boolean);
    const arr = [...existing];
    while (arr.length < totalQty) arr.push('');
    setImeiInputs(arr);
  };

  const handleUpdateOrder = async (orderId: string, updates: {
    status?: string;
    tracking_number?: string;
    notes?: string;
  }) => {
    try {
      await updateOrder({
        id: orderId,
        ...updates,
        sendNotification,
      });
      toast.success('Comandă actualizată cu succes');
      if (updates.status) {
        setSelectedOrder(null);
      }
    } catch (error: any) {
      toast.error(error.message || 'Eroare la actualizarea comenzii');
    }
  };

  const filteredOrders = useMemo(() => {
    const baseList = statusFilter === 'all' ? orders : orders.filter((o) => o.status === statusFilter);
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseList;

    return baseList.filter((o) => {
      if (imeiMatchedOrderIds && imeiMatchedOrderIds.has(o.id)) return true;
      const addr = (o.shipping_address as any) || {};
      const haystack = [
        o.id,
        o.id.slice(0, 8),
        o.customer_email,
        o.customer_name,
        o.tracking_number,
        addr.phone,
        addr.name,
        addr.address,
        addr.city,
        ...o.items.map((it) => it.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [orders, statusFilter, searchQuery, imeiMatchedOrderIds]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
          >
            <p className="text-sm text-muted-foreground">Total Comenzi</p>
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
          </motion.div>
          {Object.entries(statusConfig).slice(0, 4).map(([status, config], index) => (
            <motion.div
              key={status}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: (index + 1) * 0.05 }}
              className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
            >
              <p className="text-sm text-muted-foreground">{config.label}</p>
              <p className={`text-2xl font-bold ${config.color}`}>
                {stats[status as keyof typeof stats]}
              </p>
            </motion.div>
          ))}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
          >
            <p className="text-sm text-muted-foreground">Venituri</p>
            <p className="text-2xl font-bold text-primary">{formatPrice(stats.totalRevenue)}</p>
          </motion.div>
        </div>
      )}

      {/* Filter & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">Comenzi Cumpărare</h2>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full sm:w-auto">
          <div className="relative flex-1 sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Caută IMEI, ID, email, telefon, produs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 hover:bg-muted rounded"
                aria-label="Șterge căutarea"
              >
                <X className="w-3.5 h-3.5 text-muted-foreground" />
              </button>
            )}
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue placeholder="Filtrează status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toate Statusurile</SelectItem>
              {Object.entries(statusConfig).map(([status, config]) => (
                <SelectItem key={status} value={status}>{config.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-card rounded-2xl border border-border/50 shadow-card overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <ShoppingCart className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">Nu s-au găsit comenzi</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">ID Comandă</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Client</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Articole</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Total</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Data</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Acțiuni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filteredOrders.map((order) => {
                  const status = statusConfig[order.status] || statusConfig.pending;
                  const StatusIcon = status.icon;
                  return (
                    <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm text-foreground">
                          #{order.id.slice(0, 8).toUpperCase()}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-foreground">{order.customer_name || 'Vizitator'}</p>
                          <p className="text-sm text-muted-foreground">{order.customer_email}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-foreground">
                          {order.items.length} {order.items.length === 1 ? 'articol' : 'articole'}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-bold text-foreground">{formatPrice(Number(order.total_amount))}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${status.bg} ${status.color}`}>
                          <StatusIcon className="w-4 h-4" />
                          {status.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {new Date(order.created_at).toLocaleDateString('ro-RO')}
                      </td>
                      <td className="px-6 py-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedOrder(order);
                            setTrackingNumber(order.tracking_number || '');
                            setNotes(order.notes || '');
                            const totalQty = order.items.reduce((s, it) => s + (it.quantity || 1), 0);
                            setImeiInputs(Array(totalQty).fill(''));
                          }}
                        >
                          <Eye className="w-4 h-4 mr-1" />
                          Gestionează
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Dialog */}
      <Dialog open={!!selectedOrder} onOpenChange={(open) => !open && setSelectedOrder(null)}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Comandă #{selectedOrder?.id.slice(0, 8).toUpperCase()}
            </DialogTitle>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-6">
              {/* Order Items */}
              <div className="bg-muted/50 rounded-xl p-4">
                <h3 className="font-semibold text-foreground mb-3">Articole Comandă</h3>
                <div className="space-y-3">
                  {selectedOrder.items.map((item, idx) => {
                    const batteryFee = Number((item as any).battery_fee || 0);
                    const hasNewBattery = (item as any).battery_option === 'new' && batteryFee > 0;
                    const lineTotal = (item.price + (hasNewBattery ? batteryFee : 0)) * item.quantity;
                    return (
                      <div key={idx} className="flex items-center gap-4">
                        {item.image_url && (
                          <img 
                            src={item.image_url} 
                            alt={item.name}
                            className="w-12 h-12 object-cover rounded-lg"
                          />
                        )}
                        <div className="flex-1">
                          <p className="font-medium text-foreground">{item.name}</p>
                          <p className="text-sm text-muted-foreground">
                            Cant.: {item.quantity}
                            {(item as any).condition && ` • ${(item as any).condition}`}
                            {(item as any).storage && ` • ${(item as any).storage}`}
                            {(item as any).color && ` • ${(item as any).color}`}
                          </p>
                          {hasNewBattery && (
                            <p className="text-sm text-primary font-medium mt-1">
                              🔋 Baterie nouă: +{formatPrice(batteryFee)} / buc
                            </p>
                          )}
                        </div>
                        <p className="font-bold text-foreground">{formatPrice(lineTotal)}</p>
                      </div>
                    );
                  })}
                  <div className="border-t border-border pt-3 flex justify-between">
                    <span className="font-semibold">Total</span>
                    <span className="font-bold text-primary">{formatPrice(Number(selectedOrder.total_amount))}</span>
                  </div>
                </div>
              </div>

              {/* Customer & Shipping Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-muted/50 rounded-xl p-4">
                  <h3 className="font-semibold text-foreground mb-3">Client</h3>
                  <div className="space-y-2 text-sm">
                    {selectedOrder.customer_name && (
                      <p className="font-medium">{selectedOrder.customer_name}</p>
                    )}
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-muted-foreground" />
                      <span>{selectedOrder.customer_email}</span>
                    </div>
                    {(selectedOrder.shipping_address as any)?.phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="w-4 h-4 text-muted-foreground" />
                        <a
                          href={`tel:${(selectedOrder.shipping_address as any).phone}`}
                          className="text-primary hover:underline font-medium"
                        >
                          {(selectedOrder.shipping_address as any).phone}
                        </a>
                      </div>
                    )}
                  </div>
                </div>

                {selectedOrder.shipping_address && (
                  <div className="bg-muted/50 rounded-xl p-4">
                    <h3 className="font-semibold text-foreground mb-3">Adresă livrare</h3>
                    <div className="flex items-start gap-2 text-sm">
                      <MapPin className="w-4 h-4 text-muted-foreground mt-0.5" />
                      <div>
                        <p className="font-medium">{selectedOrder.shipping_address.name}</p>
                        <p>{selectedOrder.shipping_address.address}</p>
                        <p>
                          {selectedOrder.shipping_address.city}
                          {selectedOrder.shipping_address.state && `, ${selectedOrder.shipping_address.state}`}
                          {selectedOrder.shipping_address.zip && ` ${selectedOrder.shipping_address.zip}`}
                        </p>
                        {selectedOrder.shipping_address.country && (
                          <p className="text-muted-foreground">{selectedOrder.shipping_address.country}</p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Tracking Number */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Număr de Tracking</label>
                <div className="flex gap-2">
                  <Input
                    placeholder="Introdu numărul de tracking..."
                    value={trackingNumber}
                    onChange={(e) => setTrackingNumber(e.target.value)}
                  />
                  <Button
                    variant="outline"
                    onClick={() => handleUpdateOrder(selectedOrder.id, { tracking_number: trackingNumber })}
                    disabled={isUpdating || !trackingNumber}
                  >
                    {isUpdating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </Button>
                </div>
                {selectedOrder.tracking_number && (
                  <p className="text-sm text-muted-foreground">
                    Curent: {selectedOrder.tracking_number}
                  </p>
                )}
              </div>

              {/* IMEI Inputs (admin-only, visible to user read-only after save) */}
              <div className="space-y-2 bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900 rounded-xl p-4">
                <label className="text-sm font-medium text-foreground">
                  IMEI dispozitive ({imeiInputs.length})
                </label>
                <p className="text-xs text-muted-foreground mb-2">
                  Vizibil utilizatorului doar după salvare. Userul nu poate modifica.
                </p>
                <div className="space-y-2">
                  {imeiInputs.map((val, i) => (
                    <Input
                      key={i}
                      placeholder={`IMEI #${i + 1}`}
                      value={val}
                      onChange={(e) => {
                        const next = [...imeiInputs];
                        next[i] = e.target.value;
                        setImeiInputs(next);
                      }}
                    />
                  ))}
                </div>
                <Button
                  size="sm"
                  onClick={() => setOrderImei.mutate({ orderId: selectedOrder.id, imeis: imeiInputs })}
                  disabled={setOrderImei.isPending}
                >
                  {setOrderImei.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
                  Salvează IMEI
                </Button>
                {orderUnits.length > 0 && (
                  <div className="mt-3 pt-3 border-t border-amber-200 dark:border-amber-900 text-xs">
                    <p className="font-medium mb-1">IMEI înregistrate:</p>
                    {orderUnits.filter((u) => u.imei).map((u) => (
                      <p key={u.id} className="font-mono">{u.imei}</p>
                    ))}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Note Interne</label>
                <Textarea
                  placeholder="Adaugă note interne..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                />
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleUpdateOrder(selectedOrder.id, { notes })}
                  disabled={isUpdating}
                >
                  Salvează Note
                </Button>
              </div>

              {/* Send Notification Toggle */}
              <div className="flex items-center gap-2">
                <Checkbox
                  id="sendNotification"
                  checked={sendNotification}
                  onCheckedChange={(checked) => setSendNotification(checked as boolean)}
                />
                <label htmlFor="sendNotification" className="text-sm text-foreground">
                  Trimite notificare email clientului la schimbarea statusului
                </label>
              </div>

              {/* Status Update */}
              <div className="space-y-3">
                <h3 className="font-semibold text-foreground">Actualizare Status</h3>
                <div className="flex flex-wrap gap-2">
                  {statusOrder.map((status) => {
                    const config = statusConfig[status];
                    const StatusIcon = config.icon;
                    const isActive = selectedOrder.status === status;
                    return (
                      <Button
                        key={status}
                        variant={isActive ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => handleUpdateOrder(selectedOrder.id, { status })}
                        disabled={isUpdating || isActive}
                        className={isActive ? 'bg-primary' : ''}
                      >
                        <StatusIcon className="w-4 h-4 mr-1" />
                        {config.label}
                      </Button>
                    );
                  })}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpdateOrder(selectedOrder.id, { status: 'cancelled' })}
                    disabled={isUpdating || selectedOrder.status === 'cancelled'}
                    className="text-destructive border-destructive hover:bg-destructive hover:text-destructive-foreground"
                  >
                    <XCircle className="w-4 h-4 mr-1" />
                    Anulează
                  </Button>
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PurchaseOrderManagement;
