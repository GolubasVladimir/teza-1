import { useState } from 'react';
import { motion } from 'framer-motion';
import { Wrench, Loader2, Clock, CheckCircle, XCircle, Truck, Package, Hammer, PackageCheck, Search, Eye, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from '@/components/ui/select';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { toast } from 'sonner';
import ReturnPhotos from '@/components/ReturnPhotos';
import {
  useAdminWarranties, useUpdateWarranty, warrantyStatusLabel,
  type WarrantyRow, type WarrantyStatus,
} from '@/hooks/useWarranties';

const statusConfig: Record<WarrantyStatus, { icon: typeof Clock; color: string; bg: string }> = {
  new: { icon: Clock, color: 'text-amber-600', bg: 'bg-amber-100 dark:bg-amber-900/30' },
  in_review: { icon: Package, color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-900/30' },
  awaiting_pickup: { icon: Truck, color: 'text-purple-600', bg: 'bg-purple-100 dark:bg-purple-900/30' },
  received: { icon: CheckCircle, color: 'text-cyan-600', bg: 'bg-cyan-100 dark:bg-cyan-900/30' },
  in_repair: { icon: Hammer, color: 'text-orange-600', bg: 'bg-orange-100 dark:bg-orange-900/30' },
  repaired: { icon: CheckCircle, color: 'text-emerald-600', bg: 'bg-emerald-100 dark:bg-emerald-900/30' },
  shipped_back: { icon: Truck, color: 'text-blue-600', bg: 'bg-blue-100 dark:bg-blue-900/30' },
  completed: { icon: PackageCheck, color: 'text-emerald-700', bg: 'bg-emerald-100 dark:bg-emerald-900/30' },
  rejected: { icon: XCircle, color: 'text-destructive', bg: 'bg-destructive/10' },
};

const statusOrder: WarrantyStatus[] = ['new', 'in_review', 'awaiting_pickup', 'received', 'in_repair', 'repaired', 'shipped_back', 'completed', 'rejected'];

const WarrantyManagement = () => {
  const { data: warranties, isLoading } = useAdminWarranties();
  const updateWarranty = useUpdateWarranty();
  
  // Implicit setat pe statusul 'new' ("În așteptare") la intrarea în pagină
  const [filter, setFilter] = useState<WarrantyStatus | 'all'>('new');
  const [selected, setSelected] = useState<WarrantyRow | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  const [adminNotes, setAdminNotes] = useState('');
  const [newStatus, setNewStatus] = useState<WarrantyStatus>('new');
  const [searchQuery, setSearchQuery] = useState('');

  const handleOpenModal = (w: WarrantyRow) => {
    setSelected(w);
    setAdminNotes(w.admin_notes || '');
    setNewStatus(w.status);
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    if (!selected) return;
    try {
      const updates: Parameters<typeof updateWarranty.mutateAsync>[0] = {
        id: selected.id,
        status: newStatus,
        admin_notes: adminNotes || undefined,
      };
      if (newStatus === 'received' && !selected.received_at) updates.received_at = new Date().toISOString();
      if (newStatus === 'completed' && !selected.completed_at) updates.completed_at = new Date().toISOString();
      
      await updateWarranty.mutateAsync(updates);
      toast.success('Garanție actualizată cu succes');
      setIsModalOpen(false);
      setSelected(null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Eroare la salvare');
    }
  };

  const filtered = warranties?.filter((w) => {
    const matchesStatus = filter === 'all' || w.status === filter;
    if (!matchesStatus) return false;
    
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    return (
      w.imei?.toLowerCase().includes(q) ||
      w.id.toLowerCase().includes(q) ||
      w.order_id.toLowerCase().includes(q) ||
      w.product_name?.toLowerCase().includes(q)
    );
  }) ?? [];

  const stats = warranties?.reduce(
    (acc, w) => { acc.total++; acc[w.status]++; return acc; },
    { total: 0, new: 0, in_review: 0, awaiting_pickup: 0, received: 0, in_repair: 0, repaired: 0, shipped_back: 0, completed: 0, rejected: 0 } as Record<string, number>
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
      {/* Carduri mari de statistici animate tip clienți/comenzi */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-10 gap-3">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
          >
            <p className="text-sm text-muted-foreground">Total Cereri</p>
            <p className="text-2xl font-bold text-foreground">{stats.total}</p>
          </motion.div>
          {statusOrder.map((status, index) => {
            const config = statusConfig[status];
            return (
              <motion.div
                key={status}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: (index + 1) * 0.03 }}
                className="bg-card rounded-xl border border-border/50 p-4 shadow-card"
              >
                <p className="text-sm text-muted-foreground">{warrantyStatusLabel[status]}</p>
                <p className={`text-2xl font-bold ${config.color}`}>
                  {stats[status]}
                </p>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Zonă de Control & Căutare identică cu Retururi */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">Cereri de Garanție</h2>
        <div className="flex flex-col sm:flex-row gap-2 sm:items-center w-full sm:w-auto">
          
          {/* Căutare cu buton de ștergere rapidă (X) */}
          <div className="relative flex-1 sm:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Caută IMEI, ID, produs..."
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

          {/* Selector Status tip Chenar Dropdown în colț */}
          <Select value={filter} onValueChange={(v) => setFilter(v as WarrantyStatus | 'all')}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue placeholder="Filtrează status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toate Statusurile</SelectItem>
              {Object.entries(statusConfig).map(([status, config]) => (
                <SelectItem key={status} value={status}>{warrantyStatusLabel[status]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Tabel cu înregistrări administrative curate */}
      <div className="bg-card rounded-2xl border border-border/50 shadow-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <Wrench className="w-12 h-12 text-muted-foreground mx-auto mb-4 opacity-40" />
            <p className="text-muted-foreground">Nu s-au găsit cereri de garanție</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-muted/50">
                <tr>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">ID Garanție / Comandă</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Produs</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Status</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Data</th>
                  <th className="text-left px-6 py-4 text-sm font-medium text-muted-foreground">Acțiuni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {filtered.map((w) => {
                  const cfg = statusConfig[w.status] || statusConfig.new;
                  const StatusIcon = cfg.icon;
                  return (
                    <tr key={w.id} className="hover:bg-muted/30 transition-colors">
                      <td className="px-6 py-4">
                        <p className="font-mono text-sm text-foreground">
                          #{w.id.slice(0, 8).toUpperCase()}
                        </p>
                        <p className="text-xs text-muted-foreground font-mono">
                          Cmd: #{w.order_id.slice(0, 8).toUpperCase()}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-foreground">{w.product_name || 'Produs'}</p>
                          {w.imei && <p className="text-xs font-mono text-muted-foreground">IMEI: {w.imei}</p>}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${cfg.bg} ${cfg.color}`}>
                          <StatusIcon className="w-4 h-4" />
                          {warrantyStatusLabel[w.status]}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-muted-foreground">
                        {new Date(w.created_at).toLocaleDateString('ro-RO')}
                      </td>
                      <td className="px-6 py-4">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenModal(w)}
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

      {/* POPUP MODAL CENTRALIZAT PENTRU DETALII (Model perfect integrat) */}
      <Dialog open={isModalOpen} onOpenChange={(open) => { if (!open) { setIsModalOpen(false); setSelected(null); } }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-xl font-bold">
              <Wrench className="w-5 h-5 text-primary" /> Detalii Cerere Garanție
            </DialogTitle>
          </DialogHeader>

          {selected && (
            <div className="space-y-5 pt-2">
              {/* Informații Dispozitiv în Modal */}
              <div className="grid grid-cols-2 gap-3 p-4 rounded-xl bg-muted/40 border border-border/40 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Produs</div>
                  <div className="font-semibold text-foreground">{selected.product_name || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">IMEI</div>
                  <div className="font-mono text-xs font-medium">{selected.imei || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Culoare</div>
                  <div className="font-medium">{selected.product_color || '-'}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Memorie</div>
                  <div className="font-medium">{selected.product_storage || '-'}</div>
                </div>
                {selected.pickup_date && (
                  <div className="col-span-2">
                    <div className="text-xs text-muted-foreground">Data solicitată pentru ridicare</div>
                    <div className="font-medium">{new Date(selected.pickup_date).toLocaleDateString('ro-RO')}</div>
                  </div>
                )}
                <div className="col-span-2 pt-2 border-t border-border/40">
                  <div className="text-xs text-muted-foreground">Defecțiune semnalată (Motiv)</div>
                  <div className="font-medium text-foreground whitespace-pre-wrap">{selected.reason}</div>
                </div>

                {selected.pickup_address && (
                  <div className="col-span-2 pt-2 border-t border-border/40 text-xs">
                    <div className="text-xs text-muted-foreground mb-1">Adresă de ridicare curier</div>
                    <div className="text-sm font-medium text-foreground">
                      {(selected.pickup_address as { address?: string }).address}
                      {(selected.pickup_address as { city?: string }).city && `, ${(selected.pickup_address as { city: string }).city}`}
                      {(selected.pickup_address as { phone?: string }).phone && (
                        <p className="text-xs text-primary font-mono mt-1">Tel. contact: {(selected.pickup_address as { phone: string }).phone}</p>
                      )}
                    </div>
                  </div>
                )}

                {Array.isArray(selected.images) && selected.images.length > 0 && (
                  <div className="col-span-2 pt-2 border-t border-border/40">
                    <div className="text-xs text-muted-foreground mb-1 font-medium">Poze defect atașate ({selected.images.length})</div>
                    <ReturnPhotos images={selected.images} size="md" />
                  </div>
                )}
              </div>

              {/* Formular Modificare și Note Service */}
              <div className="space-y-3 p-4 rounded-xl border border-border/60 bg-muted/30">
                <h4 className="text-sm font-semibold text-foreground">Actualizare Garanție</h4>
                
                <div className="space-y-1">
                  <Label className="text-xs">Schimbă Status Garanție</Label>
                  <Select value={newStatus} onValueChange={(v) => setNewStatus(v as WarrantyStatus)}>
                    <SelectTrigger className="bg-background"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {(Object.keys(warrantyStatusLabel) as WarrantyStatus[]).map((s) => (
                        <SelectItem key={s} value={s}>{warrantyStatusLabel[s]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1">
                  <Label className="text-xs">Note service / Istoric reparație (vizibil pentru client)</Label>
                  <Textarea
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    rows={3}
                    placeholder="Adaugă detalii despre diagnosticare, componente înlocuite sau refuz..."
                    className="bg-background"
                  />
                </div>

                <Button onClick={handleSave} disabled={updateWarranty.isPending} className="w-full mt-2">
                  {updateWarranty.isPending ? (
                    <><Loader2 className="w-4 h-4 mr-2 animate-spin" /> Se salvează...</>
                  ) : (
                    'Salvează modificările'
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

export default WarrantyManagement;