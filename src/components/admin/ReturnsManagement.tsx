import { useState } from 'react';
import { motion } from 'framer-motion';
import { RotateCcw, Loader2, Clock, CheckCircle, XCircle, Truck, Package, Wallet, User, Mail, Phone, MapPin, Hash, ShoppingBag, Calendar, ChevronDown, Search } from 'lucide-react';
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
import { toast } from 'sonner';
import ReturnPhotos from '@/components/ReturnPhotos';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAdminReturns, useUpdateReturn, type ReturnRow, type ReturnStatus } from '@/hooks/useReturns';
import { formatPrice } from '@/lib/currency';

const statusConfig: Record<ReturnStatus, { icon: typeof Clock; color: string; bg: string; label: string }> = {
  new: { icon: Clock, color: 'text-amber-600', bg: 'bg-amber-100 dark:bg-amber-900/30', label: 'În așteptare' },
  in_review: { icon: Package, color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-900/30', label: 'În analiză' },
  awaiting_pickup: { icon: Truck, color: 'text-purple-600', bg: 'bg-purple-100 dark:bg-purple-900/30', label: 'Așteptare ridicare' },
  received: { icon: CheckCircle, color: 'text-cyan-600', bg: 'bg-cyan-100 dark:bg-cyan-900/30', label: 'Recepționat' },
  refunded: { icon: Wallet, color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-900/30', label: 'Rambursat' },
  rejected: { icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10', label: 'Respins' },
};

const ReturnsManagement = () => {
  const { data: returns, isLoading } = useAdminReturns();
  const updateReturn = useUpdateReturn();
  
  // 1. Statusul implicit la intrare setat pe 'new' ("În așteptare")
  const [filter, setFilter] = useState<ReturnStatus | 'all'>('new');
  const [selected, setSelected] = useState<ReturnRow | null>(null);
  const [adminNotes, setAdminNotes] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [newStatus, setNewStatus] = useState<ReturnStatus>('new');
  
  // Stare nouă pentru bara de căutare
  const [searchQuery, setSearchQuery] = useState('');

  const handleOpen = (r: ReturnRow) => {
    if (selected?.id === r.id) {
      setSelected(null);
      return;
    }
    setSelected(r);
    setAdminNotes(r.admin_notes || '');
    setRefundAmount(r.refund_amount?.toString() || '');
    setNewStatus(r.status);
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
      setSelected(null);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Eroare');
    }
  };

  // Detalii comandă + statistici client pentru returul selectat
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
    enabled: !!selected,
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
    enabled: !!selected,
  });

  // Filtrare combinată: Status + Bară de căutare extinsă (IMEI, ID, Email, Telefon, Produs)
  const filtered = returns?.filter((r) => {
    const matchesStatus = filter === 'all' || r.status === filter;
    
    if (!matchesStatus) return false;
    if (!searchQuery) return true;

    const query = searchQuery.toLowerCase();
    const matchesImei = r.imei?.toLowerCase().includes(query);
    const matchesId = r.id.toLowerCase().includes(query) || r.order_id.toLowerCase().includes(query);
    const matchesProduct = r.product_name?.toLowerCase().includes(query);
    const matchesEmail = orderDetails?.customer_email?.toLowerCase().includes(query);
    
    // Extragere telefon din adresa de livrare dacă există structurată
    const shippingPhone = (orderDetails?.shipping_address as any)?.phone?.toLowerCase() || '';
    const matchesPhone = shippingPhone.includes(query);

    return matchesImei || matchesId || matchesProduct || matchesEmail || matchesPhone;
  }) ?? [];

  const stats = returns?.reduce(
    (acc, r) => {
      acc.total++;
      acc[r.status]++;
      return acc;
    },
    { total: 0, new: 0, in_review: 0, awaiting_pickup: 0, received: 0, refunded: 0, rejected: 0 } as Record<string, number>
  );

  return (
    <div className="space-y-6">
      {/* Structură Tab-uri Identică cu Comenzi Cumpărare */}
      {stats && (
        <div className="flex flex-wrap gap-2 border-b border-border/60 pb-2">
          <button
            onClick={() => setFilter('all')}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-all ${
              filter === 'all' 
                ? 'border-primary text-primary bg-primary/5' 
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            Toate ({stats.total})
          </button>
          {(Object.keys(statusConfig) as ReturnStatus[]).map((s) => (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`px-4 py-2 text-sm font-medium rounded-t-lg border-b-2 transition-all ${
                filter === s 
                  ? 'border-primary text-primary bg-primary/5' 
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {statusConfig[s].label} ({stats[s]})
            </button>
          ))}
        </div>
      )}

      {/* 2. Bară de căutare cu placeholder-ul exact solicitat */}
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          type="text"
          placeholder="Caută IMEI, ID, email, telefon, produs..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-9 bg-card border-border/60 text-sm focus-visible:ring-primary"
        />
      </div>

      {/* List */}
      <div className="bg-card rounded-2xl border border-border/50 shadow-card overflow-hidden">
        <div className="px-6 py-4 border-b border-border/50">
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <RotateCcw className="w-5 h-5" /> Cereri de retur ({filtered.length})
          </h2>
        </div>
        {isLoading ? (
          <div className="p-12 text-center"><Loader2 className="w-6 h-6 animate-spin mx-auto" /></div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-muted-foreground">
            <RotateCcw className="w-10 h-10 mx-auto mb-3 opacity-40" />
            Nicio cerere de retur găsită
          </div>
        ) : (
          <div className="divide-y divide-border/50">
            {filtered.map((r, i) => {
              const cfg = statusConfig[r.status];
              const Icon = cfg.icon;
              const isOpen = selected?.id === r.id;
              return (
                <motion.div
                  key={r.id}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.03 }}
                >
                  {/* 3. Titlul/Elementul complet din listă este complet interactiv pentru deschiderea paginii detaliate */}
                  <div
                    onClick={() => handleOpen(r)}
                    className="w-full p-4 hover:bg-muted/30 transition-colors text-left flex items-center gap-4 cursor-pointer"
                  >
                    <div className={`w-10 h-10 rounded-full ${cfg.bg} flex items-center justify-center flex-shrink-0`}>
                      <Icon className={`w-5 h-5 ${cfg.color}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        {/* Clasa hover:underline adăugată pentru un comportament vizual nativ ca la Oferte Vânzători */}
                        <span className="font-medium truncate text-foreground hover:underline">{r.product_name || 'Produs'}</span>
                        {r.imei && (
                          <span className="text-xs font-mono text-muted-foreground hidden sm:inline">
                            IMEI: {r.imei}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {r.reason} • Comanda #{r.order_id.slice(0, 8).toUpperCase()} • {new Date(r.created_at).toLocaleDateString('ro-RO')}
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap ${cfg.bg} ${cfg.color}`}>
                      {cfg.label}
                    </span>
                    <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </div>
                  {isOpen && selected && (
                    <div className="px-4 pb-6 pt-4 space-y-4 bg-muted/20 border-t border-border/40">
                      <div className="grid grid-cols-2 gap-3 p-3 rounded-lg bg-card text-sm">
                        <div>
                          <div className="text-xs text-muted-foreground">Produs</div>
                          <div className="font-medium">{selected.product_name || '-'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground">IMEI</div>
                          <div className="font-mono text-xs">{selected.imei || 'Neasociat'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground">Culoare</div>
                          <div>{selected.product_color || '-'}</div>
                        </div>
                        <div>
                          <div className="text-xs text-muted-foreground">Memorie</div>
                          <div>{selected.product_storage || '-'}</div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-xs text-muted-foreground">Motiv</div>
                          <div>{selected.reason}</div>
                        </div>
                        {selected.description && (
                          <div className="col-span-2">
                            <div className="text-xs text-muted-foreground">Descriere</div>
                            <div className="italic text-muted-foreground">"{selected.description}"</div>
                          </div>
                        )}
                        {Array.isArray((selected as any).images) && (selected as any).images.length > 0 && (
                          <div className="col-span-2">
                            <div className="text-xs text-muted-foreground mb-1">Poze atașate ({(selected as any).images.length})</div>
                            <ReturnPhotos images={(selected as any).images as string[]} size="md" />
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg border border-border/50 bg-card flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                            <ShoppingBag className="w-5 h-5 text-primary" />
                          </div>
                          <div>
                            <div className="text-xs text-muted-foreground">Comenzi totale</div>
                            <div className="text-lg font-bold text-foreground">{customerStats?.totalOrders ?? '-'}</div>
                          </div>
                        </div>
                        <div className="p-3 rounded-lg border border-border/50 bg-card flex items-center gap-3">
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
                        <div className="rounded-lg border border-border/50 bg-card p-4 space-y-3">
                          <div className="flex items-center justify-between">
                            <h4 className="font-semibold text-foreground flex items-center gap-2">
                              <Hash className="w-4 h-4" />
                              Comandă #{orderDetails.id.slice(0, 8).toUpperCase()}
                            </h4>
                            <span className="text-sm font-bold text-primary">
                              {formatPrice(Number(orderDetails.total_amount))}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm">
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
                                <span>Tracking: <span className="text-foreground font-medium">{orderDetails.tracking_number}</span></span>
                              </div>
                            )}
                          </div>

                          {orderDetails.shipping_address && (
                            <div className="pt-3 border-t border-border/50">
                              <h5 className="text-xs font-semibold text-foreground mb-1 flex items-center gap-1.5">
                                <MapPin className="w-3.5 h-3.5" />
                                Adresă de livrare
                              </h5>
                              <div className="text-sm space-y-0.5">
                                {(orderDetails.shipping_address as any).name && (
                                  <p className="font-medium text-foreground">{(orderDetails.shipping_address as any).name}</p>
                                )}
                                {(orderDetails.shipping_address as any).address && (
                                  <p className="text-muted-foreground">{(orderDetails.shipping_address as any).address}</p>
                                )}
                                <p className="text-muted-foreground">
                                  {(orderDetails.shipping_address as any).city}
                                  {(orderDetails.shipping_address as any).state && `, ${(orderDetails.shipping_address as any).state}`}
                                  {(orderDetails.shipping_address as any).zip && ` ${(orderDetails.shipping_address as any).zip}`}
                                </p>
                                {(orderDetails.shipping_address as any).phone && (
                                  <p className="flex items-center gap-1.5 mt-1.5 pt-1.5 border-t border-border/40">
                                    <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                                    <span className="font-medium text-foreground text-sm">{(orderDetails.shipping_address as any).phone}</span>
                                  </p>
                                )}
                              </div>
                            </div>
                          )}

                          {Array.isArray(orderDetails.items) && orderDetails.items.length > 0 && (
                            <div className="pt-3 border-t border-border/50">
                              <h5 className="text-xs font-semibold text-foreground mb-2">
                                Produse din comandă ({orderDetails.items.length})
                              </h5>
                              <div className="space-y-2">
                                {(orderDetails.items as any[]).map((it, i) => (
                                  <div key={i} className="flex items-center gap-3 p-2 rounded bg-background border border-border/40">
                                    {it.image_url ? (
                                      <img src={it.image_url} alt={it.name} className="w-10 h-10 rounded object-cover flex-shrink-0" />
                                    ) : (
                                      <div className="w-10 h-10 rounded bg-secondary flex items-center justify-center flex-shrink-0">
                                        <Package className="w-4 h-4 text-muted-foreground" />
                                      </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm font-medium text-foreground truncate">
                                        {it.brand ? `${it.brand} ${it.name}` : it.name}
                                      </p>
                                      <p className="text-xs text-muted-foreground">
                                        {it.quantity}x · {formatPrice(Number(it.price))}
                                        {it.storage ? ` · ${it.storage}` : ''}
                                        {it.color ? ` · ${it.color}` : ''}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-2 p-3 rounded-lg bg-card">
                        <Label>Status</Label>
                        <Select value={newStatus} onValueChange={(v) => setNewStatus(v as ReturnStatus)}>
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(Object.keys(statusConfig) as ReturnStatus[]).map((s) => (
                              <SelectItem key={s} value={s}>{statusConfig[s].label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>

                        <Label>Notițe pentru client</Label>
                        <Textarea
                          value={adminNotes}
                          onChange={(e) => setAdminNotes(e.target.value)}
                          rows={3}
                          placeholder="Răspunsul tău către client..."
                        />

                        <Label>Sumă rambursată (MDL)</Label>
                        <Input
                          type="number"
                          step="0.01"
                          value={refundAmount}
                          onChange={(e) => setRefundAmount(e.target.value)}
                          placeholder="0.00"
                        />
                        {selected.refund_amount && (
                          <p className="text-xs text-emerald-600">
                            Curent: {formatPrice(Number(selected.refund_amount))}
                          </p>
                        )}

                        <Button onClick={handleSave} disabled={updateReturn.isPending} className="w-full mt-2">
                          {updateReturn.isPending ? (
                            <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Salvare...</>
                          ) : (
                            'Salvează modificările'
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};

export default ReturnsManagement;