import React, { useMemo, useState } from 'react';
import { Coins, Flame, Hammer, Navigation, RefreshCw, Shield, ShoppingBag, Sparkles, Swords, Trash2, Wand2, Wrench, X } from 'lucide-react';
import { ART_ASSETS } from '../assets/art';
import { BALANCE, ELEMENT_NAMES, JOB_NAMES, describeSpecial } from '../game/data';
import { createItemFromTemplate, getScrollLearnStatus } from '../game/combat';
import {
  formatAffixLabel,
  getAffixTransferCost,
  getDismantleYield,
  getElementEnchantCost,
  getForgeUpgradeCost,
  getShopPrice,
  getShopStock,
} from '../game/engine';
import {
  EquipPreview,
  canAddItemToInventory,
  canEquipItem,
  getShopItemInfo,
  sellAdvice,
  summarizeSellAdvice,
} from '../game/equipPreview';
import type { ArmorItem, ElementType, GameItem, GameState, WeaponItem } from '../game/types';

interface ShopModalProps {
  state: GameState;
  onClose: () => void;
  onBuy: (tpl: Record<string, any>, customPrice?: number) => void;
  onRefreshShop: () => void;
  onBuyUtility: (kind: 'torch' | 'waystone') => void;
  onUpgradeGear: (slot: 'weapon' | 'armor') => void;
  onDismantleItem: (item: WeaponItem | ArmorItem) => void;
  onTransferAffix: (affixId: string, slot: 'weapon' | 'armor') => void;
  onEnchantWeapon: (element: Exclude<ElementType, 'physical' | 'poison'>) => void;
  onSell: (item: GameItem, sellAll?: boolean) => void;
  onSellRecommended: () => void;
}

const ENCHANT_ELEMENTS: Array<Exclude<ElementType, 'physical' | 'poison'>> = [
  'fire',
  'ice',
  'lightning',
  'holy',
  'shadow',
];

export const ShopModal: React.FC<ShopModalProps> = ({
  state,
  onClose,
  onBuy,
  onRefreshShop,
  onBuyUtility,
  onUpgradeGear,
  onDismantleItem,
  onTransferAffix,
  onEnchantWeapon,
  onSell,
  onSellRecommended,
}) => {
  const player = state.player;
  const [mode, setMode] = useState<'buy' | 'forge' | 'dismantle' | 'sell'>('buy');
  const [cat, setCat] = useState<'all' | 'potion' | 'weapon' | 'armor' | 'scroll'>('all');
  const [hoverGear, setHoverGear] = useState<WeaponItem | ArmorItem | null>(null);

  const stock = useMemo(() => getShopStock(state), [state.shopSeed, player.talents.fortune]);
  const filteredRegular = useMemo(
    () => (cat === 'all' ? stock.regular : stock.regular.filter((it) => it.itemType === cat)),
    [stock.regular, cat]
  );

  // Memoize previewable item samples so templates aren't recreated per render
  const gearPreviewMap = useMemo(() => {
    const map = new Map<string, GameItem>();
    for (const tpl of stock.regular) {
      map.set(`reg_${tpl.name}`, createItemFromTemplate(tpl));
    }
    for (const offer of stock.featured) {
      map.set(`feat_${offer.tpl.name}`, createItemFromTemplate(offer.tpl));
    }
    return map;
  }, [stock]);

  const bagItems: GameItem[] = [
    ...player.inventory.potions,
    ...player.inventory.scrolls,
    ...player.inventory.weapons,
    ...player.inventory.armors,
  ];
  const sellSummary = summarizeSellAdvice(player);
  const preview = hoverGear ? EquipPreview.preview(player, hoverGear) : null;

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#343c4d]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded border border-amber-500/50 bg-[#1a202c] overflow-hidden shrink-0">
              <img
                src={ART_ASSETS.shopPortrait}
                alt="边境商人"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div>
              <div className="flex items-center gap-2 font-bold text-amber-100">
                <ShoppingBag className="w-4 h-4 text-amber-400" />
                <span>边境杂货铺与铁匠工坊</span>
              </div>
              <div className="text-xs text-slate-400">
                货价 9 折起 · 特惠 85 折 · 回收 6 折
                {(player.talents.fortune ?? 0) >= 3 && (
                  <span className="text-emerald-400"> · 秘宝Lv.3 额外9折已生效</span>
                )}{' '}
                · 金币 <span className="font-mono-num text-yellow-400">{player.gold}</span> · 精华{' '}
                <span className="font-mono-num text-violet-300">{player.essence ?? 0}</span>
              </div>
            </div>
          </div>

          <button type="button" onClick={onClose} className="rpg-btn px-2.5 py-1 rounded text-xs">
            <X className="w-4 h-4" />
            <span>离开商店</span>
          </button>
        </div>

        {/* Mode Switch */}
        <div className="px-5 pt-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#2a3142] pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('buy')}
              className={`rpg-btn px-3.5 py-1.5 rounded text-xs ${
                mode === 'buy' ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
              }`}
            >
              购买补给与装备
            </button>
            <button
              type="button"
              onClick={() => setMode('forge')}
              className={`rpg-btn px-3.5 py-1.5 rounded text-xs ${
                mode === 'forge' ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
              }`}
            >
              <Hammer className="w-3.5 h-3.5 text-orange-400" />
              <span>铁匠锻造</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('dismantle')}
              className={`rpg-btn px-3.5 py-1.5 rounded text-xs ${
                mode === 'dismantle' ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
              }`}
            >
              <Wrench className="w-3.5 h-3.5 text-violet-400" />
              <span>分解与附魔</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('sell')}
              className={`rpg-btn px-3.5 py-1.5 rounded text-xs ${
                mode === 'sell' ? 'border-amber-400 bg-[#252d3f] text-amber-200' : ''
              }`}
            >
              出售背包物品 ({bagItems.length})
            </button>
          </div>

          {mode === 'buy' ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', '全部'],
                  ['potion', '药水'],
                  ['weapon', '武器'],
                  ['armor', '护甲'],
                  ['scroll', '卷轴'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setCat(k)}
                  className={`rpg-btn px-2.5 py-1 rounded text-xs ${
                    cat === k ? 'border-sky-400 text-sky-200 bg-[#1f293d]' : ''
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : mode === 'sell' && sellSummary.items.length > 0 ? (
            <button
              type="button"
              onClick={onSellRecommended}
              className="rpg-btn px-3 py-1.5 rounded text-xs border-emerald-500/60 text-emerald-200"
            >
              <Trash2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                一键卖出建议物品 ({sellSummary.items.length} 组 · +{sellSummary.totalGold}G)
              </span>
            </button>
          ) : null}
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-8 space-y-3 max-h-[58vh] overflow-y-auto pr-1">
            {mode === 'buy' ? (
              <>
                {/* Utility Supplies */}
                <div className="bg-[#0e131c] border border-[#2f3b4e] rounded-lg p-3 space-y-2">
                  <div className="text-xs font-bold text-amber-200">边境探索工具</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="flex items-center justify-between gap-2 bg-[#161c28] border border-[#2f3748] rounded px-2.5 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-orange-200">
                          <Flame className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                          <span>探路火把 (持有 ×{player.utilities?.torches ?? 0})</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          驱散周围 {BALANCE.TORCH_RADIUS} 格迷雾
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={player.gold < BALANCE.TORCH_COST}
                        onClick={() => onBuyUtility('torch')}
                        className="rpg-btn px-2.5 py-1.5 rounded text-xs shrink-0"
                      >
                        <Coins className="w-3 h-3 text-yellow-400" />
                        <span className="font-mono-num">{BALANCE.TORCH_COST}G</span>
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 bg-[#161c28] border border-[#2f3748] rounded px-2.5 py-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 font-bold text-sky-200">
                          <Navigation className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          <span>驿站传送卷轴 (持有 ×{player.utilities?.waystones ?? 0})</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          瞬移至已发现的旅馆或商店
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={player.gold < BALANCE.WAYSTONE_COST}
                        onClick={() => onBuyUtility('waystone')}
                        className="rpg-btn px-2.5 py-1.5 rounded text-xs shrink-0"
                      >
                        <Coins className="w-3 h-3 text-yellow-400" />
                        <span className="font-mono-num">{BALANCE.WAYSTONE_COST}G</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Featured Discounted Shelf */}
                <div className="bg-[#121622] border border-amber-500/40 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-amber-300">今日特惠（85 折稀有好货）</span>
                    <button
                      type="button"
                      disabled={player.gold < BALANCE.SHOP_REFRESH_COST}
                      onClick={onRefreshShop}
                      className="rpg-btn px-2.5 py-1 rounded text-[11px]"
                    >
                      <RefreshCw className="w-3 h-3 text-amber-300" />
                      <span className="font-mono-num">刷新货架 ({BALANCE.SHOP_REFRESH_COST}G)</span>
                    </button>
                  </div>
                  <div className="space-y-2">
                    {stock.featured.map((offer, idx) => {
                      const sample = gearPreviewMap.get(`feat_${offer.tpl.name}`) ?? createItemFromTemplate(offer.tpl);
                      const isGear = sample.itemType === 'weapon' || sample.itemType === 'armor';
                      const gearSample = isGear ? (sample as WeaponItem | ArmorItem) : null;
                      const tag = gearSample ? EquipPreview.compareTag(player, gearSample) : null;
                      const canAfford = player.gold >= offer.price;
                      const hasRoom = canAddItemToInventory(player, sample);
                      const scrollCue =
                        offer.tpl.itemType === 'scroll' ? getScrollLearnStatus(offer.tpl.spellEnum, player) : null;

                      return (
                        <div
                          key={`feat_${offer.tpl.name}_${idx}`}
                          onMouseEnter={() => {
                            if (gearSample) setHoverGear(gearSample);
                          }}
                          className="flex items-center justify-between gap-3 p-2.5 rounded border bg-[#191f2e] border-amber-500/35 hover:border-amber-400"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                              <span className="text-amber-200">{offer.tpl.name}</span>
                              {tag && (
                                <span
                                  className={`font-mono-num ${
                                    tag.tone === 'good'
                                      ? 'text-emerald-400'
                                      : tag.tone === 'bad'
                                      ? 'text-rose-400'
                                      : 'text-slate-400'
                                  }`}
                                >
                                  {tag.text}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-300 mt-0.5">{getShopItemInfo(offer.tpl)}</div>
                            {scrollCue && (
                              <div className="text-[11px] mt-0.5 text-sky-300 flex items-center gap-1">
                                <Sparkles className="w-3 h-3 shrink-0" />
                                <span>{scrollCue.text}</span>
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={!canAfford || !hasRoom}
                            onClick={() => onBuy(offer.tpl, offer.price)}
                            className="rpg-btn rpg-btn-primary px-3 py-1.5 rounded text-xs shrink-0"
                          >
                            <Coins className="w-3.5 h-3.5 text-yellow-300" />
                            <span className="font-mono-num">
                              {!hasRoom ? '背包已满' : `${offer.price}G (原${offer.originalPrice})`}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Standard Catalog */}
                {filteredRegular.map((tpl, idx) => {
                  const price = getShopPrice(tpl, player);
                  const canAfford = player.gold >= price;
                  const sample = gearPreviewMap.get(`reg_${tpl.name}`) ?? createItemFromTemplate(tpl);
                  const hasRoom = canAddItemToInventory(player, sample);
                  const isGear = sample.itemType === 'weapon' || sample.itemType === 'armor';
                  const gearInstance = isGear ? (sample as WeaponItem | ArmorItem) : null;
                  const tag = gearInstance ? EquipPreview.compareTag(player, gearInstance) : null;
                  const jobAllowed = gearInstance ? canEquipItem(gearInstance, player.job) : true;
                  const scrollCue = tpl.itemType === 'scroll' ? getScrollLearnStatus(tpl.spellEnum, player) : null;

                  return (
                    <div
                      key={`${tpl.name}_${idx}`}
                      onMouseEnter={() => {
                        if (gearInstance) setHoverGear(gearInstance);
                      }}
                      className="flex items-center justify-between gap-3 p-2.5 rounded border bg-[#161b26] border-[#2f3748] hover:border-amber-500/60"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                          <span className="text-slate-100">{tpl.name}</span>
                          {tag && (
                            <span
                              className={`font-mono-num ${
                                tag.tone === 'good'
                                  ? 'text-emerald-400'
                                  : tag.tone === 'bad'
                                  ? 'text-rose-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {tag.text}
                            </span>
                          )}
                          {!jobAllowed && (
                            <span className="text-rose-400">
                              限{(tpl.jobRestriction as Array<'warrior' | 'mage'>).map((j) => JOB_NAMES[j]).join('/')}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">{getShopItemInfo(tpl)}</div>
                        {scrollCue && (
                          <div
                            className={`text-[11px] mt-0.5 flex items-center gap-1 ${
                              scrollCue.tone === 'good'
                                ? 'text-emerald-400'
                                : scrollCue.tone === 'warn'
                                ? 'text-amber-300'
                                : scrollCue.tone === 'bad'
                                ? 'text-rose-400'
                                : 'text-slate-400'
                            }`}
                          >
                            <Sparkles className="w-3 h-3 shrink-0" />
                            <span>{scrollCue.text}</span>
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={!canAfford || !hasRoom}
                        onClick={() => onBuy(tpl)}
                        className="rpg-btn px-3 py-1.5 rounded text-xs shrink-0"
                      >
                        <Coins className="w-3.5 h-3.5 text-yellow-400" />
                        <span className="font-mono-num">{!hasRoom ? '背包已满' : `${price}G 购买`}</span>
                      </button>
                    </div>
                  );
                })}
              </>
            ) : mode === 'forge' ? (
              <div className="space-y-3">
                <div className="bg-[#0e131c] border border-[#2f3b4e] rounded-lg p-3 text-xs text-slate-300 leading-relaxed">
                  铁匠可为已装备的武器与护甲进行精炼锻造（最高 +{BALANCE.FORGE_MAX_LEVEL}）：武器每次提升 ATK+2 与 伤害+1~2；护甲每次提升 DEF+2。
                </div>

                {(['weapon', 'armor'] as const).map((slot) => {
                  const gear = slot === 'weapon' ? player.weapon : player.armor;
                  const isEmpty = !gear || gear.isEmpty;
                  const lv = gear?.upgradeLevel ?? 0;
                  const maxed = lv >= BALANCE.FORGE_MAX_LEVEL;
                  const cost = isEmpty ? 0 : getForgeUpgradeCost(gear, player);
                  const canAfford = player.gold >= cost;

                  return (
                    <div
                      key={slot}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg border bg-[#161b26] border-[#323b4e]"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-sm font-bold text-amber-100">
                          {slot === 'weapon' ? (
                            <Swords className="w-4 h-4 text-rose-400" />
                          ) : (
                            <Shield className="w-4 h-4 text-sky-400" />
                          )}
                          <span>
                            {isEmpty ? `未装备${slot === 'weapon' ? '武器' : '护甲'}` : gear.name}
                          </span>
                          {!isEmpty && lv > 0 && (
                            <span className="font-mono-num text-amber-300">+{lv}</span>
                          )}
                        </div>
                        {!isEmpty && (
                          <div className="text-xs text-slate-300 font-mono-num">
                            {gear.itemType === 'weapon'
                              ? `当前 ATK+${gear.ATK} · 伤害 ${gear.damageRange[0]}-${gear.damageRange[1]}${
                                  maxed ? '' : `  →  强化后 ATK+${gear.ATK + 2} · 伤害 ${gear.damageRange[0] + 1}-${gear.damageRange[1] + 2}`
                                }`
                              : `当前 DEF+${gear.DEF}${maxed ? '' : `  →  强化后 DEF+${gear.DEF + 2}`}`}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        disabled={isEmpty || maxed || !canAfford}
                        onClick={() => onUpgradeGear(slot)}
                        className="rpg-btn rpg-btn-primary px-4 py-2 rounded text-xs shrink-0"
                      >
                        <Hammer className="w-3.5 h-3.5" />
                        <span className="font-mono-num">
                          {isEmpty ? '需先装备' : maxed ? '已满级' : `锻造强化 (${cost}G)`}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : mode === 'dismantle' ? (
              (() => {
                const bagGear: Array<WeaponItem | ArmorItem> = [
                  ...player.inventory.weapons,
                  ...player.inventory.armors,
                ];
                const transferCost = getAffixTransferCost(player);
                const enchantCost = getElementEnchantCost(player);
                const affixes = player.storedAffixes ?? [];
                const essence = player.essence ?? 0;

                return (
                  <div className="space-y-4">
                    {/* Resource & Element Enchant */}
                    <div className="bg-[#0e131c] border border-[#2f3b4e] rounded-lg p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-violet-200 flex items-center gap-1.5">
                          <Wand2 className="w-3.5 h-3.5 text-violet-400" />
                          <span>武器元素附魔（{enchantCost.essence} 精华 + {enchantCost.gold}G）</span>
                        </span>
                        <span className="font-mono-num text-slate-300">
                          当前持有：<span className="text-violet-300">{essence} 精华</span> ·{' '}
                          <span className="text-yellow-400">{player.gold}G</span>
                        </span>
                      </div>
                      {player.weapon.isEmpty ? (
                        <div className="text-xs text-slate-400">当前未装备武器，请先装备武器再进行附魔。</div>
                      ) : (
                        <>
                          <div className="text-xs text-slate-300">
                            当前武器：<span className="font-semibold text-amber-100">{player.weapon.name}</span> · 属性：{' '}
                            <span className="text-amber-300 font-semibold">
                              {player.weapon.element ? ELEMENT_NAMES[player.weapon.element] : '纯物理'}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {ENCHANT_ELEMENTS.map((elem) => {
                              const same = player.weapon.element === elem;
                              const canPay = essence >= enchantCost.essence && player.gold >= enchantCost.gold;
                              return (
                                <button
                                  key={elem}
                                  type="button"
                                  disabled={same || !canPay}
                                  onClick={() => onEnchantWeapon(elem)}
                                  className={`rpg-btn px-2.5 py-1.5 rounded text-xs ${
                                    same ? 'border-amber-400 text-amber-200 bg-[#252d3f]' : ''
                                  }`}
                                >
                                  <span>{same ? `当前:${ELEMENT_NAMES[elem]}` : `附魔·${ELEMENT_NAMES[elem]}`}</span>
                                </button>
                              );
                            })}
                          </div>
                        </>
                      )}
                    </div>

                    {/* Stored Affixes -> Transplant */}
                    <div className="bg-[#0e131c] border border-[#2f3b4e] rounded-lg p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-amber-200">
                          词条库与移植（{affixes.length}/{BALANCE.MAX_STORED_AFFIXES} · 每次 {transferCost.essence} 精华 + {transferCost.gold}G）
                        </span>
                        <span className="text-[11px] text-slate-400">每件装备最多 {BALANCE.MAX_ITEM_SPECIAL_KEYS} 个词条</span>
                      </div>
                      {affixes.length === 0 ? (
                        <div className="text-xs text-slate-400">
                          暂无已提取词条。分解带有特殊词条的装备即可剥离词条存入此处。
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {affixes.map((af) => {
                            const canPay = essence >= transferCost.essence && player.gold >= transferCost.gold;
                            return (
                              <div
                                key={af.id}
                                className="flex flex-wrap items-center justify-between gap-2 bg-[#161b26] border border-[#2f3748] rounded px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span className="font-bold text-amber-200">
                                    {formatAffixLabel(af.key, af.value)}
                                  </span>
                                  <span className="text-slate-400 ml-2">来自「{af.sourceName}」</span>
                                </div>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={player.weapon.isEmpty || !canPay}
                                    onClick={() => onTransferAffix(af.id, 'weapon')}
                                    className="rpg-btn px-2.5 py-1 rounded text-[11px]"
                                  >
                                    移植武器
                                  </button>
                                  <button
                                    type="button"
                                    disabled={player.armor.isEmpty || !canPay}
                                    onClick={() => onTransferAffix(af.id, 'armor')}
                                    className="rpg-btn px-2.5 py-1 rounded text-[11px]"
                                  >
                                    移植护甲
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Backpack Gear Dismantle */}
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-slate-200">分解背包装备 ({bagGear.length})</div>
                      {bagGear.length === 0 ? (
                        <div className="text-xs text-slate-400 py-4 text-center">背包里暂无可用于分解的武器或护甲。</div>
                      ) : (
                        bagGear.map((it) => {
                          const yld = getDismantleYield(it);
                          return (
                            <div
                              key={it.itemId}
                              onMouseEnter={() => setHoverGear(it)}
                              className="flex items-center justify-between gap-3 p-2.5 rounded border bg-[#161b26] border-[#2f3748]"
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-bold text-slate-100">
                                  {it.name}
                                  {(it.upgradeLevel ?? 0) > 0 && (
                                    <span className="ml-1 font-mono-num text-amber-300">+{it.upgradeLevel}</span>
                                  )}
                                  {it.itemType === 'weapon' && it.element && (
                                    <span className="ml-2 text-amber-300">· {ELEMENT_NAMES[it.element]}属性</span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                                  {describeSpecial(it.special) || '无特殊词条'} · 分解得 {yld.essence} 精华
                                  {yld.affix ? ` + 提取「${formatAffixLabel(yld.affix.key, yld.affix.value)}」` : ''}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDismantleItem(it)}
                                className="rpg-btn px-3 py-1.5 rounded text-xs border-violet-500/60 text-violet-200 shrink-0"
                              >
                                <Wrench className="w-3.5 h-3.5 text-violet-400" />
                                <span className="font-mono-num">分解 +{yld.essence} 精华</span>
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })()
            ) : bagItems.length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">背包空空如也。</div>
            ) : (
              bagItems.map((it) => {
                const unitGold = Math.max(1, Math.trunc(it.value * BALANCE.SELL_PRICE_RATIO));
                const qty = it.itemType === 'potion' || it.itemType === 'scroll' ? (it.quantity ?? 1) : 1;
                const adv = sellAdvice(it, player);
                return (
                  <div
                    key={it.itemId}
                    onMouseEnter={() => {
                      if (it.itemType === 'weapon' || it.itemType === 'armor') setHoverGear(it);
                    }}
                    className="flex items-center justify-between gap-3 p-2.5 rounded border bg-[#161b26] border-[#2f3748]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <span className="text-slate-100">
                          {it.name}
                          {(it.itemType === 'weapon' || it.itemType === 'armor') && (it.upgradeLevel ?? 0) > 0
                            ? ` +${it.upgradeLevel}`
                            : ''}
                          {qty > 1 ? ` ×${qty}` : ''}
                        </span>
                        {adv.reason && (
                          <span
                            className={
                              adv.tone === 'keep'
                                ? 'text-sky-300'
                                : adv.tone === 'good'
                                ? 'text-emerald-400'
                                : 'text-slate-400'
                            }
                          >
                            · {adv.reason}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">单件原价 {it.value}G</div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSell(it, false)}
                        className="rpg-btn px-3 py-1.5 rounded text-xs"
                      >
                        <Coins className="w-3.5 h-3.5 text-yellow-400" />
                        <span className="font-mono-num">+{unitGold}G 卖1个</span>
                      </button>
                      {qty > 1 && (
                        <button
                          type="button"
                          onClick={() => onSell(it, true)}
                          className="rpg-btn px-2.5 py-1.5 rounded text-xs border-amber-500/50 text-amber-200"
                        >
                          <span className="font-mono-num">全卖 +{unitGold * qty}G</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right: Live EquipPreview on Shop Hover */}
          <div className="lg:col-span-4 bg-[#0d1118] border border-[#343c4d] rounded-lg p-4">
            <div className="text-xs font-bold text-amber-200 mb-2">装备试穿对比</div>
            {!preview ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                将鼠标移至商店或背包中的武器、护甲，可实时查看装备属性变化。
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="font-semibold text-slate-100">
                  {preview.currentName} → {preview.newName}
                </div>
                <div className="space-y-1">
                  {preview.metrics
                    .filter((m) => m.deltaText !== '不变')
                    .map((m) => (
                      <div key={m.key} className="flex justify-between">
                        <span className="text-slate-400">{m.label}</span>
                        <span
                          className={`font-mono-num font-semibold ${
                            m.style === 'good' ? 'text-emerald-400' : m.style === 'bad' ? 'text-rose-400' : 'text-slate-300'
                          }`}
                        >
                          {EquipPreview.formatValue(m.after, m.unit)} ({m.deltaText})
                        </span>
                      </div>
                    ))}
                </div>
                <div
                  className={`pt-2 border-t border-[#252d3c] font-semibold ${
                    preview.verdictStyle === 'good'
                      ? 'text-emerald-400'
                      : preview.verdictStyle === 'bad'
                      ? 'text-rose-400'
                      : preview.verdictStyle === 'warn'
                      ? 'text-amber-300'
                      : 'text-slate-400'
                  }`}
                >
                  {preview.verdictText}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

