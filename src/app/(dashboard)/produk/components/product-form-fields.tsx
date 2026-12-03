"use client";

import { useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ImagePlus,
  Plus,
  Trash2,
  Save,
  X,
  Loader2,
  Sparkles,
  RefreshCw,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  CloudOff,
  ChevronRight,
  Eye,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { apiFetch, ApiError } from "@/lib/api";
import { Category } from "@/lib/types";
import {
  PhotoManager,
  createPhotoItems,
  photoListsEqual,
  revokePreviews,
  type PhotoItem,
  type VariantChoice,
  type ImageVariantLink,
} from "@/app/(dashboard)/produk/components/photo-manager";
import { formatRupiah } from "@/lib/format";
import { OlshopLinksCard } from "@/app/(dashboard)/produk/components/olshop-links-card";
import {
  OLSHOP_PLATFORMS,
  emptyOlshopState,
  olshopStateEqual,
  validateOlshopUrlClient,
  type OlshopFormState,
  type OlshopPlatform,
} from "@/lib/olshop";
import { cn } from "@/lib/utils";

/** Cartesian product helper (sebelumnya dari @/data/products) */
function cartesian(arrays: string[][]): string[][] {
  return arrays.reduce<string[][]>(
    (acc, curr) => acc.flatMap((a) => curr.map((b) => [...a, b])),
    [[]]
  );
}

export type ProductFormInitialValues = {
  name: string;
  categoryId: string;
  price: string;
  shortDesc: string;
  description: string;
  limited: boolean;
  shopeeUrl?: string;
  olshop?: OlshopFormState;
  singleStock: string;
  variantOptions: { name: string; valuesText: string }[];
  variantStocks: Record<string, string>;
  variantIds?: Record<string, string>;
  hasStory: boolean;
  story: { title: string; body: string; process: string };
  existingImages?: string[];
  initialImageVariants?: ImageVariantLink[];
  existingProcessImages?: string[];
};

// [PATCH-3] Berkas yang dipilih di form (belum diunggah). Dikirim ke onSubmit sebagai argumen kedua
// supaya halaman pemanggil (mis. Tambah Produk) dapat mengunggahnya ke POST /api/upload/multiple.
export type ProductFormExtras = {
  photos?: File[];
  processPhotos?: File[];
  photoItems: PhotoItem[];
  processItems: PhotoItem[];
  initialPhotoItems: PhotoItem[];
  initialProcessItems: PhotoItem[];
};

export const emptyInitialValues: ProductFormInitialValues = {
  name: "",
  categoryId: "",
  price: "",
  shortDesc: "",
  description: "",
  limited: false,
  shopeeUrl: "",
  olshop: emptyOlshopState(),
  singleStock: "",
  variantOptions: [],
  variantStocks: {},
  variantIds: {},
  hasStory: false,
  story: { title: "", body: "", process: "" },
  existingImages: [],
};

type Errors = {
  name?: string;
  price?: string;
  photo?: string;
  olshop?: string;
};

export type ProductApprovalProps = {
  status: "menunggu" | "ditolak" | "disetujui";
  onApprove: () => Promise<void>;
  onSaveAndApprove: (values: ProductFormInitialValues, extras?: ProductFormExtras) => Promise<void>;
  onReject: () => void;
  busy?: boolean;
  backHref: string;
};

export function ProductFormFields({
  initialValues,
  submitLabel,
  submitting = false,
  onSubmit,
  mode = "create",
  approval,
  rejectedPhotoIds,
}: {
  initialValues: ProductFormInitialValues;
  submitLabel: string;
  submitting?: boolean;
  onSubmit: (values: ProductFormInitialValues, extras?: ProductFormExtras) => void; // [PATCH-3]
  mode?: "create" | "edit";
  approval?: ProductApprovalProps;
  rejectedPhotoIds?: Set<string>;
}) {
  const [categories, setCategories] = useState<Category[]>([]);

  useEffect(() => {
    apiFetch<{ categories: Category[] }>("/api/categories")
      .then((res) => setCategories(res.categories || []))
      .catch(() => {/* kategori gagal dimuat — select tetap bisa diisi manual */});
  }, []);
  const router = useRouter();
  const [name, setName] = useState(initialValues.name);
  const [categoryId, setCategoryId] = useState(initialValues.categoryId);
  const [price, setPrice] = useState(initialValues.price);
  const [shortDesc, setShortDesc] = useState(initialValues.shortDesc);
  const [description, setDescription] = useState(initialValues.description);
  const [limited, setLimited] = useState(initialValues.limited);
  const [singleStock, setSingleStock] = useState(initialValues.singleStock);
  const [variantOptions, setVariantOptions] = useState(
    initialValues.variantOptions,
  );
  const [variantStocks, setVariantStocks] = useState(initialValues.variantStocks);
  const [hasStory, setHasStory] = useState(initialValues.hasStory);
  const [storyTitle, setStoryTitle] = useState(initialValues.story.title);
  const [storyBody, setStoryBody] = useState(initialValues.story.body);
  const [storyProcess, setStoryProcess] = useState(
    initialValues.story.process,
  );
  const [initialPhotoItems, setInitialPhotoItems] = useState<PhotoItem[]>(() =>
    createPhotoItems(
      initialValues.existingImages ?? [],
      initialValues.initialImageVariants ?? [],
      initialValues.variantOptions
        .map((o) => ({ option: o.name.trim(), values: o.valuesText.split(",").map((v) => v.trim()).filter(Boolean) }))
        .filter((o) => o.option && o.values.length > 0),
    )
  );
  const [photoItems, setPhotoItems] = useState<PhotoItem[]>(initialPhotoItems);

  const [initialProcessItems, setInitialProcessItems] = useState<PhotoItem[]>(() =>
    createPhotoItems(initialValues.existingProcessImages ?? [])
  );
  const [processItems, setProcessItems] = useState<PhotoItem[]>(initialProcessItems);

  const [errors, setErrors] = useState<Errors>({});
  const [olshop, setOlshop] = useState<OlshopFormState>(initialValues.olshop ?? emptyOlshopState());
  const [olshopErrors, setOlshopErrors] = useState<Partial<Record<OlshopPlatform, string>>>({});

  /** Pemeriksaan sisi klien untuk link marketplace (backend tetap memeriksa ulang). */
  function checkOlshop(): Partial<Record<OlshopPlatform, string>> {
    const found: Partial<Record<OlshopPlatform, string>> = {};
    for (const p of OLSHOP_PLATFORMS) {
      if (olshop[p].mode === "khusus") {
        const msg = validateOlshopUrlClient(p, olshop[p].url);
        if (msg) found[p] = msg;
      }
    }
    return found;
  }

  const isDirty = useMemo(() => {
    if (name !== initialValues.name) return true;
    if (categoryId !== initialValues.categoryId) return true;
    if (price !== initialValues.price) return true;
    if (shortDesc !== initialValues.shortDesc) return true;
    if (description !== initialValues.description) return true;
    if (limited !== initialValues.limited) return true;
    if (singleStock !== initialValues.singleStock) return true;
    const stockKeys = new Set([
      ...Object.keys(initialValues.variantStocks),
      ...Object.keys(variantStocks),
    ]);
    if ([...stockKeys].some((key) => variantStocks[key] !== initialValues.variantStocks[key])) return true;
    if (hasStory !== initialValues.hasStory) return true;
    if (storyTitle !== initialValues.story.title) return true;
    if (storyBody !== initialValues.story.body) return true;
    if (storyProcess !== initialValues.story.process) return true;
    if (!photoListsEqual(photoItems, initialPhotoItems)) return true;
    if (!photoListsEqual(processItems, initialProcessItems)) return true;
    if (!olshopStateEqual(olshop, initialValues.olshop ?? emptyOlshopState())) return true;
    return false;
  }, [
    olshop,
    name,
    categoryId,
    price,
    shortDesc,
    description,
    limited,
    singleStock,
    variantStocks,
    hasStory,
    storyTitle,
    storyBody,
    storyProcess,
    photoItems,
    initialPhotoItems,
    processItems,
    initialProcessItems,
    initialValues,
  ]);

  function addOption() {
    if (variantOptions.length >= 3) return;
    setVariantOptions((prev) => [...prev, { name: "", valuesText: "" }]);
  }

  function removeOption(idx: number) {
    setVariantOptions((prev) => prev.filter((_, i) => i !== idx));
  }

  function updateOption(
    idx: number,
    field: "name" | "valuesText",
    value: string,
  ) {
    setVariantOptions((prev) =>
      prev.map((o, i) => (i === idx ? { ...o, [field]: value } : o)),
    );
  }

  // Derive valid option axes + their cartesian product of combinations.
  const parsedOptions = useMemo(
    () =>
      variantOptions.map((o) => ({
        name: o.name.trim(),
        values: o.valuesText
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean),
      })),
    [variantOptions],
  );
  const optionsComplete =
    parsedOptions.length > 0 &&
    parsedOptions.every((o) => o.name.length > 0 && o.values.length > 0);
  const combos = useMemo(
    () => (optionsComplete ? cartesian(parsedOptions.map((o) => o.values)) : []),
    [parsedOptions, optionsComplete],
  );

  const variantChoices: VariantChoice[] | undefined = useMemo(() => {
    if (mode === "edit") {
      const stored = initialValues.variantOptions
        .map((o) => ({
          option: o.name.trim(),
          values: o.valuesText.split(",").map((v) => v.trim()).filter(Boolean),
        }))
        .filter((o) => o.option && o.values.length > 0);
      return stored.length > 0 ? stored : undefined;
    }
    const current = parsedOptions.filter((o) => o.name && o.values.length > 0);
    return current.length > 0
      ? current.map((c) => ({ option: c.name, values: c.values }))
      : undefined;
  }, [mode, initialValues.variantOptions, parsedOptions]);

  // Pada Tambah, jika admin menghapus opsi/nilai sehingga link invalid, lepaskan link
  useEffect(() => {
    if (mode !== "create") return;
    if (!variantChoices || variantChoices.length === 0) {
      let detached = false;
      setPhotoItems((prev) =>
        prev.map((item) => {
        if (item.variantCombination && item.variantCombination.length > 0) {
            detached = true;
          return { ...item, variantCombination: [] };
          }
          return item;
        })
      );
      if (detached) toast.info("Tautan varian foto dilepas karena opsi varian dihapus");
      return;
    }

    let detached = false;
    setPhotoItems((prev) =>
      prev.map((item) => {
        const combination = item.variantCombination ?? [];
        if (combination.length === 0) return item;
        const valid = combination.every((part) => {
          const opt = variantChoices.find((vc) => vc.option === part.option);
          return !!opt && opt.values.includes(part.value);
        });
        if (!valid) {
          detached = true;
          return { ...item, variantCombination: [] };
        }
        return item;
      })
    );
    if (detached) {
      toast.info("Sebagian tautan varian foto disesuaikan");
    }
  }, [variantChoices, mode]);

  function resetPhotos() {
    revokePreviews(photoItems);
    setPhotoItems(initialPhotoItems);
  }

  function resetProcessPhotos() {
    revokePreviews(processItems);
    setProcessItems(initialProcessItems);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const next: Errors = {};
    if (!name.trim()) next.name = "Nama produk wajib diisi";
    if (!price.trim() || Number(price) <= 0)
      next.price = "Harga wajib diisi";
    if (photoItems.length === 0)
      next.photo = "Minimal 1 foto produk";
    const olshopFound = checkOlshop();
    setOlshopErrors(olshopFound);
    if (Object.keys(olshopFound).length > 0) next.olshop = "Periksa link marketplace";
    setErrors(next);
    if (Object.keys(next).length > 0) {
      toast.error("Lengkapi isian yang wajib diisi");
      return;
    }
    onSubmit(
      {
        name,
        categoryId,
        price,
        shortDesc,
        description,
        limited,
        shopeeUrl: initialValues.shopeeUrl,
        olshop,
        singleStock,
        variantOptions,
        variantStocks,
        variantIds: initialValues.variantIds,
        hasStory,
        story: { title: storyTitle, body: storyBody, process: storyProcess },
        existingImages: initialValues.existingImages,
        initialImageVariants: initialValues.initialImageVariants,
        existingProcessImages: initialValues.existingProcessImages,
      },
      {
        photoItems,
        processItems,
        initialPhotoItems,
        initialProcessItems,
      },
    );
  }

  const priceNum = Number(price);
  const showPriceHint = price.trim() !== "" && priceNum > 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* ===== Informasi Dasar ===== */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="font-display text-base font-bold">
            Informasi Dasar
          </CardTitle>
          <CardDescription className="text-xs">
            Detail utama produk yang tayang di toko.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>
                Nama Produk <span className="text-destructive">*</span>
              </Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Postcard Jendela Kayutangan"
                className={cn(errors.name && "border-destructive")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Kategori</Label>
              <Select value={categoryId} onValueChange={(v) => setCategoryId(v)}>
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pilih kategori" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>
                Harga <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-2.5 text-sm text-muted-foreground">
                  Rp
                </span>
                <Input
                  type="number"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="0"
                  className={cn("pl-9", errors.price && "border-destructive")}
                />
              </div>
              {errors.price && (
                <p className="text-xs text-destructive">{errors.price}</p>
              )}
              {showPriceHint && (
                <p className="text-xs text-muted-foreground">
                  Format: {formatRupiah(priceNum)}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Deskripsi Singkat</Label>
              <Input
                value={shortDesc}
                onChange={(e) => setShortDesc(e.target.value)}
                placeholder="Satu kalimat penjelas produk"
              />
              <p className="text-xs text-muted-foreground">
                Dipakai di kartu produk & hasil pencarian.
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Deskripsi Lengkap</Label>
            <Textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Bahan, ukuran, keunikan, cara perawatan, dll."
              className="min-h-28"
            />
          </div>

          {/* Limited toggle */}
          <div className="flex items-start gap-3 rounded-lg border border-border bg-secondary/30 p-4">
            <Switch
              checked={limited}
              onCheckedChange={(v) => setLimited(v === true)}
              className="mt-0.5"
            />
            <div>
              <p className="text-sm font-semibold text-foreground">
                Produk Limited Edition
              </p>
              <p className="text-xs text-muted-foreground">
                Tandai sebagai edisi terbatas (badge &ldquo;limited&rdquo; muncul
                di kartu produk).
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== Foto Produk ===== */}
      <Card>
        <CardHeader className="pb-4">
          <CardTitle className="font-display text-base font-bold">
            Foto Produk
          </CardTitle>
          <CardDescription className="text-xs">
            Unggah foto utama dan tambahan (JPG, PNG, atau WebP, maks 2 MB per foto). Foto pertama menjadi foto utama.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <PhotoManager
            items={photoItems}
            onChange={(next) => {
              setPhotoItems(next);
              if (next.length > 0 && errors.photo) {
                setErrors((prev) => ({ ...prev, photo: undefined }));
              }
            }}
            max={10}
            inputId="product-photos-input"
            label="Foto produk"
            variantChoices={variantChoices}
            dirty={!photoListsEqual(photoItems, initialPhotoItems)}
            onReset={resetPhotos}
            rejectedIds={rejectedPhotoIds}
          />
          {errors.photo && (
            <p className="mt-2 text-xs font-medium text-destructive">
              {errors.photo}
            </p>
          )}
        </CardContent>
      </Card>

      {/* ===== Varian & Stok ===== */}
      <Card id="stok" className="scroll-mt-24 transition-all duration-300">
        <CardHeader className="pb-4">
          <CardTitle className="font-display text-base font-bold">
            Varian &amp; Stok
          </CardTitle>
          <CardDescription className="text-xs">
            Kalau produk punya varian (mis. motif × ukuran), tambahkan sumbu
            opsinya di sini. Stok dihitung per kombinasi.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          {variantOptions.length === 0 ? (
            <div className="space-y-1.5">
              <Label>Stok Tunggal</Label>
              <Input
                type="number"
                value={singleStock}
                onChange={(e) => setSingleStock(e.target.value)}
                placeholder="0"
                className="max-w-xs"
              />
              <p className="text-xs text-muted-foreground">
                Produk tanpa varian. Klik &ldquo;Tambah Opsi&rdquo; kalau produk
                punya motif/ukuran/warna berbeda.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium text-muted-foreground">
                Tentukan sumbu varian. Contoh: opsi &ldquo;Motif&rdquo; dengan
                nilai &ldquo;Ubin, Sulur&rdquo;, lalu tambah opsi
                &ldquo;Ukuran&rdquo; dengan &ldquo;S, M, L&rdquo;. Stok dihitung
                per kombinasi.
              </p>
              {mode === "create" ? (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Periksa semua opsi dan nilainya sebelum menyimpan. Setelah
                  produk dibuat dan disetujui admin, struktur varian tidak
                  dapat diubah; yang dapat diedit hanya stok tiap kombinasi.
                </p>
              ) : (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Struktur varian sudah tersimpan dan dikunci agar stok,
                  pesanan, dan riwayat tetap konsisten. Anda masih bisa
                  mengubah stok setiap kombinasi di bawah.
                </p>
              )}
              {variantOptions.map((o, i) => (
                <div
                  key={i}
                  className="grid items-end gap-3 sm:grid-cols-[160px_1fr_auto]"
                >
                  <div className="space-y-1.5">
                    <Label>Nama Opsi</Label>
                    <Input
                      value={o.name}
                      onChange={(e) => updateOption(i, "name", e.target.value)}
                      placeholder="Contoh: Motif"
                      disabled={mode === "edit"}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Nilai (pisahkan koma)</Label>
                    <Input
                      value={o.valuesText}
                      onChange={(e) =>
                        updateOption(i, "valuesText", e.target.value)
                      }
                      placeholder="Contoh: Ubin, Sulur"
                      disabled={mode === "edit"}
                    />
                  </div>
                  {mode !== "edit" && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => removeOption(i)}
                      aria-label="Hapus opsi"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {mode !== "edit" && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addOption}
              disabled={variantOptions.length >= 3}
              className="gap-1.5"
            >
              <Plus className="h-4 w-4" />
              Tambah Opsi
              {variantOptions.length > 0 && ` (${variantOptions.length}/3)`}
            </Button>
          )}

          {/* Combination stock matrix */}
          {variantOptions.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">
                  Stok per Kombinasi
                </Label>
                <span className="text-xs text-muted-foreground">
                  {combos.length} kombinasi
                </span>
              </div>
              {!optionsComplete ? (
                  <p className="rounded-lg border border-dashed border-border bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
                  Lengkapi nama opsi dan minimal 1 nilai di tiap opsi untuk
                  membuat matriks stok.
                </p>
              ) : (
                <div className="max-h-72 overflow-y-auto scroll-soft rounded-lg border border-border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-card">
                      <tr className="border-b border-border text-left">
                        <th className="px-3 py-2 font-medium text-muted-foreground">
                          Kombinasi
                        </th>
                        <th className="w-32 px-3 py-2 text-right font-medium text-muted-foreground">
                          Stok
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {combos.map((combo) => {
                        const key = combo.join(" / ");
                        return (
                          <tr
                            key={key}
                            className="border-b border-border/60 last:border-0"
                          >
                            <td className="px-3 py-2 font-medium text-foreground">
                              {key}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <Input
                                type="number"
                                value={variantStocks[key] ?? ""}
                                onChange={(e) =>
                                  setVariantStocks((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder="0"
                                className="ml-auto h-9 w-24 text-right"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* ===== Link Marketplace ===== */}
      <OlshopLinksCard
        value={olshop}
        onChange={(next) => {
          setOlshop(next);
          setOlshopErrors({});
        }}
        errors={olshopErrors}
        disabled={submitting}
      />

      {/* ===== Behind the Design ===== */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <CardTitle className="font-display text-base font-bold">
                Behind the Design
              </CardTitle>
              <CardDescription className="text-xs">
                Tambahkan cerita di balik produk. Muncul di halaman detail
                produk.
              </CardDescription>
            </div>
            <Switch
              checked={hasStory}
              onCheckedChange={(v) => setHasStory(v === true)}
              className="mt-1"
            />
          </div>
        </CardHeader>
        {hasStory && (
          <CardContent className="space-y-5">
            {/* ===== Bantu Tulis dengan AI (opsional) ===== */}
            <StoryAiHelperButton
              productName={name}
              category={categories.find((c) => String(c.id) === categoryId)?.name}
              onApplyDraft={(draft) => {
                setStoryTitle(draft.title);
                setStoryBody(draft.body);
                if (draft.process.trim()) setStoryProcess(draft.process);
              }}
              hasExistingContent={
                storyTitle.trim().length > 0 ||
                storyBody.trim().length > 0 ||
                storyProcess.trim().length > 0
              }
            />

            <div className="space-y-1.5">
              <Label>Judul Cerita</Label>
              <Input
                value={storyTitle}
                onChange={(e) => setStoryTitle(e.target.value)}
                placeholder="Contoh: Jendela yang Nggak Pernah Ketutup"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Cerita</Label>
              <Textarea
                value={storyBody}
                onChange={(e) => setStoryBody(e.target.value)}
                placeholder="Cerita inspirasi di balik karya ini…"
                className="min-h-28"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Proses Pembuatan (ringkas)</Label>
              <Textarea
                value={storyProcess}
                onChange={(e) => setStoryProcess(e.target.value)}
                placeholder="Contoh: Sketsa pensil → pensil warna → pindai → cetak digital."
                className="min-h-20"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Foto Proses</Label>
              <PhotoManager
                items={processItems}
                onChange={setProcessItems}
                max={10}
                inputId="process-photos-input"
                label="Foto proses"
                dirty={!photoListsEqual(processItems, initialProcessItems)}
                onReset={resetProcessPhotos}
              />
            </div>
          </CardContent>
        )}
      </Card>

      {/* ===== Sticky action bar ===== */}
      <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-col-reverse items-stretch gap-3 border-t border-border bg-card/95 px-4 py-3.5 shadow-[0_-4px_16px_rgba(43,33,26,0.06)] backdrop-blur sm:flex-row sm:items-center sm:justify-end md:-mx-6 md:-mb-6 md:px-6 lg:-mx-8 lg:-mb-8 lg:px-8">
        {mode === "edit" && approval && approval.status === "menunggu" ? (
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push(approval.backHref)}
              className="gap-1.5"
              disabled={submitting || approval.busy}
            >
              <ArrowLeft className="h-4 w-4" />
              Kembali
            </Button>

            {approval.status === "menunggu" && (
              <Button
                type="button"
                variant="outline"
                className="gap-1.5 border-destructive text-destructive hover:bg-destructive hover:text-white hover:border-destructive"
                onClick={approval.onReject}
                disabled={submitting || approval.busy}
              >
                <X className="h-4 w-4" />
                Tolak
              </Button>
            )}

            <Button
              type="submit"
              variant="outline"
              className="gap-2"
              disabled={submitting || approval.busy}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              Simpan
            </Button>

            <Button
              type="button"
              className="gap-2"
              disabled={submitting || approval.busy}
              onClick={async () => {
                if (isDirty) {
                  const next: Errors = {};
                  if (!name.trim()) next.name = "Nama produk wajib diisi";
                  if (!price.trim() || Number(price) <= 0) next.price = "Harga wajib diisi";
                  if (photoItems.length === 0) next.photo = "Minimal 1 foto produk";
                  const olshopFound = checkOlshop();
                  setOlshopErrors(olshopFound);
                  if (Object.keys(olshopFound).length > 0) next.olshop = "Periksa link marketplace";
                  setErrors(next);
                  if (Object.keys(next).length > 0) {
                    toast.error("Lengkapi isian yang wajib diisi");
                    return;
                  }
                  await approval.onSaveAndApprove(
                    {
                      name,
                      categoryId,
                      price,
                      shortDesc,
                      description,
                      limited,
                      shopeeUrl: initialValues.shopeeUrl,
                      olshop,
                      singleStock,
                      variantOptions,
                      variantStocks,
                      variantIds: initialValues.variantIds,
                      hasStory,
                      story: { title: storyTitle, body: storyBody, process: storyProcess },
                      existingImages: initialValues.existingImages,
                      initialImageVariants: initialValues.initialImageVariants,
                      existingProcessImages: initialValues.existingProcessImages,
                    },
                    {
                      photoItems,
                      processItems,
                      initialPhotoItems,
                      initialProcessItems,
                    }
                  );
                } else {
                  await approval.onApprove();
                }
              }}
            >
              {approval.busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {isDirty ? "Simpan & Setujui" : "Setujui"}
            </Button>
          </>
        ) : (
          <>
            <Button
              type="button"
              variant="ghost"
              onClick={() => router.push("/produk")}
              className="gap-1.5"
              disabled={submitting}
            >
              <ArrowLeft className="h-4 w-4" />
              Batal
            </Button>
            <Button type="submit" className="gap-2" disabled={submitting}>
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {submitLabel}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Bantu Tulis dengan AI — tombol opsional + dialog 4-state           */
/*                                                                    */
/* Menggunakan endpoint resmi: POST /api/ai/story-draft               */
/* AI TIDAK PERNAH menyimpan otomatis ke server. Hanya mengisi        */
/* Judul + Cerita di form parent via `onApplyDraft`.                  */
/* ------------------------------------------------------------------ */

type StoryAiDraft = {
  title: string;
  body: string;
  process: string;
};

type StoryAiState = "idle" | "loading" | "result" | "error";

type StoryAiError = {
  message: string;
  code?: string;
};

function StoryAiHelperButton({
  productName,
  category,
  onApplyDraft,
  hasExistingContent,
}: {
  productName?: string;
  category?: string;
  onApplyDraft: (draft: StoryAiDraft) => void;
  hasExistingContent: boolean;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 text-left transition-colors hover:border-primary/40 hover:bg-primary/10"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
          <Sparkles className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-foreground">
            Bantu Tulis dengan AI
          </span>
          <span className="block text-xs text-muted-foreground">
            Isi poin singkat, AI susun draft ceritanya.
          </span>
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-primary" />
      </button>

      <StoryAiDialog
        open={open}
        onOpenChange={setOpen}
        productName={productName}
        category={category}
        onApplyDraft={onApplyDraft}
        hasExistingContent={hasExistingContent}
      />
    </>
  );
}

function StoryAiDialog({
  open,
  onOpenChange,
  productName,
  category,
  onApplyDraft,
  hasExistingContent,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  productName?: string;
  category?: string;
  onApplyDraft: (draft: StoryAiDraft) => void;
  hasExistingContent: boolean;
}) {
  const [aiState, setAiState] = useState<StoryAiState>("idle");
  const [draft, setDraft] = useState<StoryAiDraft | null>(null);
  const [error, setError] = useState<StoryAiError | null>(null);

  const [motif, setMotif] = useState("");
  const [process, setProcess] = useState("");
  const [inspiration, setInspiration] = useState("");

  const validPoints = [motif.trim(), process.trim(), inspiration.trim()].filter(
    (p) => p.length > 0 && p.length <= 300
  );
  const totalChars = validPoints.reduce((sum, p) => sum + p.length, 0);
  const basisChars = motif.trim().length + inspiration.trim().length;
  const canGenerate = validPoints.length > 0 && totalChars >= 30 && basisChars >= 15;

  function handleOpenChange(next: boolean) {
    if (!next) {
      setTimeout(() => {
        setAiState("idle");
        setDraft(null);
        setError(null);
      }, 200);
    }
    onOpenChange(next);
  }

  async function handleGenerate() {
    if (!canGenerate) return;
    setAiState("loading");
    setError(null);

    try {
      const res = await apiFetch<{
        draft: { judul: string; isi: string; proses?: string };
        meta?: { aiGenerated: boolean };
      }>("/api/ai/story-draft", {
        method: "POST",
        body: JSON.stringify({
          productName: productName?.trim() || undefined,
          category: category?.trim() || undefined,
          motif: motif.trim() || undefined,
          process: process.trim() || undefined,
          inspiration: inspiration.trim() || undefined,
        }),
      });

      if (res?.draft?.judul && res?.draft?.isi) {
        setDraft({
          title: res.draft.judul,
          body: res.draft.isi,
          process: (res.draft.proses ?? "").trim(),
        });
        setAiState("result");
      } else {
        throw new Error("Draft tidak valid dari bantuan AI");
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError({
          message: err.message || "Bantuan AI sedang tidak tersedia",
          code: err.code,
        });
      } else if (err instanceof Error) {
        setError({ message: err.message });
      } else {
        setError({ message: "Terjadi kesalahan saat memproses permintaan AI" });
      }
      setAiState("error");
    }
  }

  function handleUseDraft() {
    if (!draft) return;
    if (hasExistingContent) {
      const ok = window.confirm(
        "Judul, isi cerita, dan proses (bila ada) akan diganti dengan draft AI. Lanjut?"
      );
      if (!ok) return;
    }
    onApplyDraft(draft);
    handleOpenChange(false);
    toast.success("Draft dimasukkan ke form. Jangan lupa simpan produk ya.");
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-display">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-primary/10 text-primary">
              <Sparkles className="h-4 w-4" />
            </span>
            Bantu Tulis dengan AI
          </DialogTitle>
          <DialogDescription>
            AI hanya memakai poin yang kamu tulis, tidak mengarang fakta.
          </DialogDescription>
        </DialogHeader>

        {/* === State: idle === */}
        {aiState === "idle" && (
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground">
              Boleh dikosongkan. Cukup isi Motif atau Inspirasi; Proses hanya diisi bila ingin AI ikut menuliskannya.
            </p>
            <StoryAiPointField
              label="Motif / objek yang digambar"
              placeholder="Contoh: Singa dengan latar arsitektur heritage Kayutangan"
              value={motif}
              onChange={setMotif}
            />
            <StoryAiPointField
              label="Proses pembuatan (opsional)"
              placeholder="Contoh: Sketsa tangan manual lalu didigitalkan dan dicetak di kertas bertekstur"
              value={process}
              onChange={setProcess}
            />
            <StoryAiPointField
              label="Inspirasi di baliknya (opsional)"
              placeholder="Contoh: Suasana sore jalan Basuki Rahmat di kala lampu jalan mulai menyala"
              value={inspiration}
              onChange={setInspiration}
            />
            {!canGenerate && (
              <p className="text-xs font-medium text-amber-600 dark:text-amber-400">
                {totalChars < 30
                  ? `Isi minimal satu poin singkat dengan total minimal 30 karakter ya (saat ini: ${totalChars}/30).`
                  : "Isi Motif atau Inspirasi sebagai dasar cerita. Proses saja belum cukup."}
              </p>
            )}
            <Button
              type="button"
              onClick={handleGenerate}
              disabled={!canGenerate}
              className="w-full gap-2"
            >
              <Sparkles className="h-4 w-4" />
              Buat Draft
            </Button>
          </div>
        )}

        {/* === State: loading === */}
        {aiState === "loading" && (
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-2 text-primary">
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-primary/30 border-t-primary" />
              <span className="text-sm font-semibold">
                AI lagi merangkai ceritamu…
              </span>
            </div>
            <div className="space-y-2">
              <div className="h-3.5 w-32 animate-pulse rounded bg-muted" />
              <div className="h-2.5 w-full animate-pulse rounded bg-muted" />
              <div className="h-2.5 w-[92%] animate-pulse rounded bg-muted" />
              <div className="h-2.5 w-[85%] animate-pulse rounded bg-muted" />
              <div className="mt-3 h-3.5 w-28 animate-pulse rounded bg-muted" />
              <div className="h-2.5 w-full animate-pulse rounded bg-muted" />
              <div className="h-2.5 w-[90%] animate-pulse rounded bg-muted" />
            </div>
          </div>
        )}

        {/* === State: result === */}
        {aiState === "result" && draft && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-amber-700 dark:text-amber-300">
              <Eye className="h-4 w-4 shrink-0" />
              <span className="text-xs font-semibold">
                Draft dari AI — periksa dulu sebelum disimpan
              </span>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Judul Cerita
              </Label>
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm font-semibold text-foreground">
                {draft.title}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                Isi Cerita
              </Label>
              <div className="max-h-60 overflow-y-auto scroll-soft rounded-lg border border-border bg-muted/40 p-3 text-sm leading-relaxed text-foreground whitespace-pre-line">
                {draft.body}
              </div>
            </div>
            {draft.process && (
              <div className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Proses Pembuatan
                </Label>
                <div className="max-h-40 overflow-y-auto scroll-soft rounded-lg border border-border bg-muted/40 p-3 text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                  {draft.process}
                </div>
              </div>
            )}
            <Button
              type="button"
              onClick={handleUseDraft}
              className="w-full gap-2"
            >
              <CheckCircle2 className="h-4 w-4" />
              Gunakan Draft Ini
            </Button>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleGenerate}
                className="gap-1.5"
              >
                <RefreshCw className="h-4 w-4" />
                Buat Ulang
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                className="gap-1.5"
              >
                <Edit3 className="h-4 w-4" />
                Tulis Sendiri
              </Button>
            </div>
          </div>
        )}

        {/* === State: error === */}
        {aiState === "error" && error && (
          <div className="space-y-4">
            <Alert variant="destructive">
              <CloudOff className="h-4 w-4" />
              <AlertTitle>Yah, ada kendala</AlertTitle>
              <AlertDescription>{error.message}</AlertDescription>
            </Alert>
            <Button
              type="button"
              onClick={handleGenerate}
              className="w-full gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Coba Lagi
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              className="w-full gap-1.5"
            >
              <Edit3 className="h-4 w-4" />
              Tulis Sendiri
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function StoryAiPointField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const over = value.length > 300;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label className="text-sm">{label}</Label>
        <span
          className={cn(
            "text-xs tabular-nums",
            over ? "text-destructive" : "text-muted-foreground"
          )}
        >
          {value.length}/300
        </span>
      </div>
      <Textarea
        value={value}
        onChange={(e) => onChange(e.target.value.slice(0, 300))}
        placeholder={placeholder}
        rows={2}
        className="resize-none"
      />
    </div>
  );
}