import { useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw, Loader2, Clock, CheckCircle, XCircle, Truck, Package, Wallet, User, Mail, Phone, MapPin, Hash, ShoppingBag, Calendar, Search, Eye, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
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
import { toast } from 'sonner';
import ReturnPhotos from '@/components/ReturnPhotos';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAdminReturns, useUpdateReturn, type ReturnRow, type ReturnStatus } from '@/hooks/useReturns';
import { formatPrice } from '@/lib/currency';

const statusConfig: Record<ReturnStatus, { icon: typeof Clock; color: string; bg: string; label: string }> = {
  new: { icon: Clock, color: 'text-amber-600', bg: 'bg-amber-100', label: 'În așteptare' },
  in_review: { icon: Package, color: 'text-blue-600', bg: 'bg-blue-100', label: 'În analiză' },
  awaiting_pickup: { icon: Truck, color: 'text-purple-600', bg: 'bg-purple-100', label: 'Așteptare ridicare' },
  received: { icon: CheckCircle, color: 'text-cyan-600', bg: 'bg-cyan-100', label: 'Recepționat' },
  refunded: { icon: Wallet, color: 'text-emerald-600', bg: 'bg-emerald-100', label: 'Rambursat' },
  rejected: { icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10', label: 'Respins' },
};

// Ordinea în care vrei să apară cardurile de statistici de sus
const statusOrder: ReturnStatus[] = ['new', 'in_review', 'awaiting_pickup', 'received', 'refunded', 'rejected'];

const ReturnsManagement = () => {
  const { data: returns, isLoading } = useAdminReturns();
  const updateReturn = useUpdateReturn();
  
  const [filter, setFilter] = useState<ReturnStatus | 'all'>('in_review');
  const [selected, setSelected] = useState<ReturnRow | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [newStatus, setNewStatus] = useState<ReturnStatus>('new');
  const [searchQuery, setSearchQuery] = useState('');

  const handleOpenModal = (r: ReturnRow) => {
    setSelected(r);
    setAdminNotes(r.admin_notes || '');
    setRefundAmount(r.refund_amount?.toString() || '');
    setNewStatus(r.status);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!selected) return;
    try {
      const updates: Parameters<typeof updateReturn.mutateAsync>[0] = {
        id: selected.id,
        status: newStatus,
        admin_notes: adminNotes || undefined,
      };
      if (refundAmount) updates.refund_amount = parseFloat(refundAmount);
      if (newStatus === 'received' && !selected.received_at) {
        updates.received_at = new Date().toISOString();
      }
      if (newStatus === 'refunded' && !selected.refunded_at) {
        updates.refunded_at = new Date().toISOString();
      }
      await updateReturn.mutateAsync(updates);
      toast.success('Retur actualizat');
      setIsModalOpen(false);
      setSelected(null);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Eroare');
    }
  };

  // Detalii comandă + statistici client
  const { data: orderDetails } = useQuery({
    queryKey: ['return-order-details', selected?.order_id],
    queryFn: async () => {
      if (!selected) return null;
      const { data, error } = await supabase
        .from('purchase_orders')
        .select('id, customer_email, customer_name, shipping_address, items, total_amount, status, tracking_number, created_at, user_id')
        .eq('id', selected.order_id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!selected && isModalOpen,
  });

  const { data: customerStats } = useQuery({
    queryKey: ['return-customer-stats', selected?.user_id, orderDetails?.user_id],
    queryFn: async () => {
      const userId = orderDetails?.user_id ?? selected?.user_id;
      const email = orderDetails?.customer_email;
      if (!userId && !email) return { totalOrders: 0, totalReturns: 0 };

      let totalOrders = 0;
      if (userId) {
        const { count } = await supabase
          .from('purchase_orders')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .neq('status', 'pending');
        totalOrders = count ?? 0;
      } else if (email) {
        const { count } = await supabase
          .from('purchase_orders')
          .select('id', { count: 'exact', head: true })
          .eq('customer_email', email)
          .neq('status', 'pending');
        totalOrders = count ?? 0;
      }

      let totalReturns = 0;
      if (userId) {
        const { count } = await supabase
          .from('returns')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId);
        totalReturns = count ?? 0;
      }

      return { totalOrders, totalReturns };
    },
    enabled: !!selected && isModalOpen && !!orderDetails,
  });

  const filtered = returns?.filter((r) => {
    const matchesStatus = filter === 'all' || r.status === filter;
    if (!matchesStatus) return false;
    
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    return (
      r.imei?.toLowerCase().includes(q) ||
      r.id.toLowerCase().includes(q) ||
      r.order_id.toLowerCase().includes(q) ||
      r.product_name?.toLowerCase().includes(q)
    );
  }) ?? [];

  // Calculare statistici exact ca în PurchaseOrderManagement
  const stats = returns?.reduce(
    (acc, r) => {
      acc.total++;
      acc[r.status]++;
      return acc;
    },
    { total: 0, new: 0, in_review: 0, awaiting_pickup: 0, received: 0, refunded: 0, rejected: 0 } as Record<string, number>
  );

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      
      {/* Chestia de deasupra (Stats Card) - Structură identică cu PurchaseOrderManagement */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
          >
            <p className="text-sm text-muted-foreground">Total Retururi</p>
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
          </motion.div>
          
          {statusOrder.map((status, index) => {
            const config = statusConfig[status];
            return (
              <motion.div
                key={status}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: (index + 1) * 0.05 }}
                className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
              >
                <p className="text-sm text-muted-foreground">{config.label}</p>
                <p className={`text-2xl font-bold ${config.color}`}>
                  {stats[status]}
                </p>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Filter & Search Bar - Aliniate fix ca în Comenzi */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">Cereri de Retur</h2>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full sm:w-auto">
          
          {/* Bara de căutare cu X */}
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

          {/* Dropdown status în colț */}
          <Select value={filter} onValueChange={setFilter}>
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

      {/* Tabel cu Cererile de Retur */}
      <div className="bg-card rounded-2xl border border-border/50 shadow-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <RotateCcw className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-40" />
            <p className="text-muted-foreground">Nu s-au găsit cereri de retur</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">ID Retur / Comandă</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Produs</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Motiv</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Data</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Acțiuni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.map((r) => {
                  const cfg = statusConfig[r.status] || statusConfig.new;
                  const StatusIcon = cfg.icon;
                  return (
                    <tr key={r.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm text-foreground">
                          #{r.id.slice(0, 8).toUpperCase()}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono">
                          Cmd: #{r.order_id.slice(0, 8).toUpperCase()}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-foreground">{r.product_name || 'Produs'}</p>
                          {r.imei && <p className="text-xs font-mono text-muted-foreground">IMEI: {r.imei}</p>}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-foreground max-w-[200px] truncate">{r.reason}</p>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${cfg.bg} ${cfg.color}`}>
                          <StatusIcon className="w-4 h-4" />
                          {cfg.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {new Date(r.created_at).toLocaleDateString('ro-RO')}
                      </td>
                      <td className="px-6 py-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenModal(r)}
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

      {/* POPUP MODAL DETALIAT */}
      <Dialog open={isModalOpen} onOpenChange={(open) => { if (!open) { setIsModalOpen(false); setSelected(null); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <RotateCcw className="w-5 h-5 text-primary" /> Detalii Cerere Retur
            </DialogTitle>
          </DialogHeader>

          {selected && (
            <div className="space-y-5 pt-2">
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-muted/40 border border-border/40 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Produs</div>
                  <div className="font-semibold text-foreground">{selected.product_name || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">IMEI</div>
                  <div className="font-mono text-xs font-medium">{selected.imei || 'Neasociat'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Culoare</div>
                  <div className="font-medium">{selected.product_color || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Memorie</div>
                  <div className="font-medium">{selected.product_storage || '-'}</div>
                </div>
                <div className="col-span-2 pt-2 border-t border-border/40">
                  <div className="text-xs text-muted-foreground">Motiv Retur</div>
                  <div className="font-medium text-foreground">{selected.reason}</div>
                </div>
                {selected.description && (
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Descriere suplimentară</div>
                    <div className="italic text-muted-foreground bg-background p-2 rounded border border-border/30 mt-1">
                      "{selected.description}"
                    </div>
                  </div>
                )}
                {Array.isArray((selected as any).images) && (selected as any).images.length > 0 && (
                  <div className="col-span-2 pt-2">
                    <div className="text-xs text-muted-foreground mb-1 font-medium">Poze atașate ({(selected as any).images.length})</div>
                    <ReturnPhotos images={(selected as any).images as string[]} size="md" />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl border border-border/50 bg-card flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                    <ShoppingBag className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Comenzi totale</div>
                    <div className="text-lg font-bold text-foreground">{customerStats?.totalOrders ?? '-'}</div>
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-border/50 bg-card flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                    <RotateCcw className="w-5 h-5 text-amber-600" />
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Retururi totale</div>
                    <div className="text-lg font-bold text-foreground">{customerStats?.totalReturns ?? '-'}</div>
                  </div>
                </div>
              </div>

              {orderDetails && (
                <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="font-semibold text-foreground flex items-center gap-2 text-sm">
                      <Hash className="w-4 h-4 text-muted-foreground" />
                      Comandă #{orderDetails.id.slice(0, 8).toUpperCase()}
                    </h4>
                    <span className="text-sm font-bold text-primary">
                      {formatPrice(Number(orderDetails.total_amount))}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Calendar className="w-4 h-4" />
                      <span>{new Date(orderDetails.created_at).toLocaleString('ro-RO')}</span>
                    </div>
                    {orderDetails.customer_name && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <User className="w-4 h-4" />
                        <span className="text-foreground font-medium">{orderDetails.customer_name}</span>
                      </div>
                    )}
                    {orderDetails.customer_email && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Mail className="w-4 h-4" />
                        <span className="truncate">{orderDetails.customer_email}</span>
                      </div>
                    )}
                    {orderDetails.tracking_number && (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <Truck className="w-4 h-4" />
                        <span>AWB: <span className="text-foreground font-medium">{orderDetails.tracking_number}</span></span>
                      </div>
                    )}
                  </div>

                  {orderDetails.shipping_address && (
                    <div className="pt-3 border-t border-border/50 text-xs">
                      <h5 className="font-semibold text-foreground mb-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-muted-foreground" />
                        Adresă de ridicare/livrare
                      </h5>
                      <div className="space-y-0.5 text-muted-foreground pl-5">
                        <p className="font-medium text-foreground">{(orderDetails.shipping_address as any).name}</p>
                        <p>{(orderDetails.shipping_address as any).address}</p>
                        <p>
                          {(orderDetails.shipping_address as any).city}
                          {(orderDetails.shipping_address as any).state && `, ${(orderDetails.shipping_address as any).state}`}
                        </p>
                        {(orderDetails.shipping_address as any).phone && (
                          <p className="flex items-center gap-1.5 mt-1 text-foreground font-medium">
                            <Phone className="w-3 h-3 text-muted-foreground" />
                            {(orderDetails.shipping_address as any).phone}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-3 p-4 rounded-xl border border-border/60 bg-muted/30">
                <h4 className="text-sm font-semibold text-foreground">Gestionare Cerere</h4>
                
                <div className="space-y-1">
                  <Label className="text-xs">Schimbă Status Retur</Label>
                  <Select value={newStatus} onValueChange={(v) => setNewStatus(v as ReturnStatus)}>
                    <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(statusConfig) as ReturnStatus[]).map((s) => (
                        <SelectItem key={s} value={s}>{statusConfig[s].label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Notițe administrative (trimise prin log/mail către client)</Label>
                  <Textarea
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    rows={3}
                    placeholder="Adaugă detalii despre verificare sau aprobare..."
                    className="bg-background"
                  />
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Sumă de rambursat (MDL)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={refundAmount}
                    onChange={(e) => setRefundAmount(e.target.value)}
                    placeholder="0.00"
                    className="bg-background"
                  />
                </div>

                <Button onClick={handleSave} disabled={updateReturn.isPending} className="w-full mt-2">
                  {updateReturn.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Se salvează...</>
                  ) : (
                    'Salvează și Actualizează Status'
                  )}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ReturnsManagement;