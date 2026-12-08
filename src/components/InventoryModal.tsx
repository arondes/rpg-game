import React, { useState } from 'react';
import { Backpack, Check, Shield, Sparkles, Swords, X } from 'lucide-react';
import { activeSets, setPieces } from '../game/combat';
import { ELEMENT_NAMES, JOB_NAMES, SET_BONUSES, SPELL_BOOK, describeSpecial } from '../game/data';
import { EquipPreview, canEquipItem } from '../game/equipPreview';
import type { ArmorItem, EquipPreviewResult, PlayerState, PotionItem, ScrollItem, WeaponItem } from '../game/types';

interface InventoryModalProps {
  player: PlayerState;
  onClose: () => void;
  onEquipItem: (item: WeaponItem | ArmorItem) => void;
  onUnequipSlot: (slot: 'weapon' | 'armor') => void;
  onUseConsumable: (item: PotionItem | ScrollItem) => void;
}

const STYLE_COLOR = {
  good: 'text-emerald-400',
  bad: 'text-rose-400',
  warn: 'text-amber-300',
  dim: 'text-slate-400',
};

export const InventoryModal: React.FC<InventoryModalProps> = ({
  player,
  onClose,
  onEquipItem,
  onUnequipSlot,
  onUseConsumable,
}) => {
  const [tab, setTab] = useState<'gear' | 'consumables'>('gear');
  const [previewItem, setPreviewItem] = useState<WeaponItem | ArmorItem | null>(
    player.inventory.weapons[0] ?? player.inventory.armors[0] ?? null
  );

  const preview: EquipPreviewResult | null = previewItem ? EquipPreview.preview(player, previewItem) : null;
  const pieces = setPieces(player);
  const sets = activeSets(player);

  return (
    <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
      <div className="rpg-panel rounded-lg w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#343c4d]">
          <div className="flex items-center gap-3 font-bold text-amber-100">
            <Backpack className="w-5 h-5 text-amber-400" />
            <span>冒险者行囊与装备对比</span>
            <span className="text-xs font-normal font-mono-num text-violet-300">
              · 符文精华 {player.essence ?? 0} · 词条库 {(player.storedAffixes ?? []).length}
            </span>
          </div>
          <button type="button" onClick={onClose} className="rpg-btn px-2.5 py-1 rounded text-xs">
            <X className="w-4 h-4" />
            <span>关闭</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Equipped + Inventory List */}
          <div className="lg:col-span-7 space-y-4">
            {/* Currently Equipped */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="bg-[#0d1118] border border-[#343c4d] rounded p-3">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                  <span className="flex items-center gap-1">
                    <Swords className="w-3.5 h-3.5 text-rose-400" /> 当前武器
                  </span>
                  {!player.weapon.isEmpty && (
                    <button
                      type="button"
                      onClick={() => onUnequipSlot('weapon')}
                      className="text-amber-300 hover:underline cursor-pointer"
                    >
                      卸下
                    </button>
                  )}
                </div>
                <div className="font-bold text-sm text-amber-100">
                  {player.weapon.name}
                  {(player.weapon.upgradeLevel ?? 0) > 0 && (
                    <span className="ml-1.5 font-mono-num text-amber-300">+{player.weapon.upgradeLevel}</span>
                  )}
                  {player.weapon.element && (
                    <span className="ml-2 text-xs text-sky-300 font-semibold">
                      {ELEMENT_NAMES[player.weapon.element]}属性
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-300 mt-0.5 font-mono-num">
                  ATK+{player.weapon.ATK} · 伤害 {player.weapon.damageRange[0]}-{player.weapon.damageRange[1]}{' '}
                  {describeSpecial(player.weapon.special)}
                </div>
              </div>

              <div className="bg-[#0d1118] border border-[#343c4d] rounded p-3">
                <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                  <span className="flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-sky-400" /> 当前护甲
                  </span>
                  {!player.armor.isEmpty && (
                    <button
                      type="button"
                      onClick={() => onUnequipSlot('armor')}
                      className="text-amber-300 hover:underline cursor-pointer"
                    >
                      卸下
                    </button>
                  )}
                </div>
                <div className="font-bold text-sm text-amber-100">
                  {player.armor.name}
                  {(player.armor.upgradeLevel ?? 0) > 0 && (
                    <span className="ml-1.5 font-mono-num text-amber-300">+{player.armor.upgradeLevel}</span>
                  )}
                </div>
                <div className="text-xs text-slate-300 mt-0.5 font-mono-num">
                  DEF+{player.armor.DEF} {describeSpecial(player.armor.special)}
                </div>
              </div>
            </div>

            {/* Active Set Status */}
            {Object.keys(pieces).length > 0 && (
              <div className="bg-[#0d1118] border border-[#343c4d] rounded px-3 py-2 text-xs">
                <span className="text-slate-400">套装进度：</span>
                {Object.entries(pieces).map(([sid, count]) => (
                  <span key={sid} className={count >= 2 ? 'text-emerald-400 font-semibold mr-3' : 'text-amber-200 mr-3'}>
                    {SET_BONUSES[sid]?.name ?? sid} ({count}/2)
                  </span>
                ))}
                {sets.map((s) => (
                  <div key={s.id} className="text-emerald-300 mt-1">
                    ✦ 已激活「{s.name}」：{s.desc}
                  </div>
                ))}
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-2 border-b border-[#2c3445] pb-2">
              <button
                type="button"
                onClick={() => setTab('gear')}
                className={`rpg-btn px-3 py-1.5 rounded text-xs ${
                  tab === 'gear' ? 'border-amber-400 text-amber-200 bg-[#252d3f]' : ''
                }`}
              >
                武器与护甲 ({player.inventory.weapons.length + player.inventory.armors.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('consumables')}
                className={`rpg-btn px-3 py-1.5 rounded text-xs ${
                  tab === 'consumables' ? 'border-amber-400 text-amber-200 bg-[#252d3f]' : ''
                }`}
              >
                药水与卷轴 ({player.inventory.potions.length + player.inventory.scrolls.length})
              </button>
            </div>

            {/* Items */}
            {tab === 'gear' ? (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {player.inventory.weapons.length === 0 && player.inventory.armors.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4">背包里暂无武器或护甲。</div>
                ) : (
                  [...player.inventory.weapons, ...player.inventory.armors].map((item) => {
                    const tag = EquipPreview.compareTag(player, item);
                    const allowed = canEquipItem(item, player.job);
                    const isSelected = previewItem?.itemId === item.itemId;
                    return (
                      <div
                        key={item.itemId}
                        onMouseEnter={() => setPreviewItem(item)}
                        onClick={() => setPreviewItem(item)}
                        className={`flex items-center justify-between gap-2 p-2.5 rounded border cursor-pointer ${
                          isSelected
                            ? 'bg-amber-950/35 border-amber-400'
                            : 'bg-[#171c28] border-[#323b4d] hover:border-slate-400'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs font-bold">
                            <span className="text-slate-100">
                              {item.name}
                              {(item.upgradeLevel ?? 0) > 0 && (
                                <span className="ml-1 font-mono-num text-amber-300">+{item.upgradeLevel}</span>
                              )}
                              {item.itemType === 'weapon' && item.element && (
                                <span className="ml-1.5 text-sky-300">· {ELEMENT_NAMES[item.element]}</span>
                              )}
                            </span>
                            <span className={`font-mono-num ${STYLE_COLOR[tag.tone]}`}>{tag.text}</span>
                            {!allowed && (
                              <span className="text-rose-400">
                                (限{(item.jobRestriction ?? []).map((j) => JOB_NAMES[j]).join('/')})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 mt-0.5 font-mono-num">
                            {item.itemType === 'weapon'
                              ? `ATK+${item.ATK} · 伤害 ${item.damageRange[0]}-${item.damageRange[1]}`
                              : `DEF+${item.DEF}`}{' '}
                            {describeSpecial(item.special)}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!allowed}
                          onClick={(e) => {
                            e.stopPropagation();
                            onEquipItem(item);
                          }}
                          className="rpg-btn px-3 py-1.5 rounded text-xs shrink-0"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>装备</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                {player.inventory.potions.length === 0 && player.inventory.scrolls.length === 0 ? (
                  <div className="text-xs text-slate-400 py-4">背包里暂无药水或卷轴。</div>
                ) : (
                  <>
                    {player.inventory.potions.map((pot) => (
                      <div
                        key={pot.itemId}
                        className="flex items-center justify-between gap-2 p-2.5 rounded border bg-[#171c28] border-[#323b4d]"
                      >
                        <div>
                          <div className="text-xs font-bold text-emerald-200">
                            {pot.name}
                            {(pot.quantity ?? 1) > 1 ? ` ×${pot.quantity}` : ''}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            恢复 {pot.healValue} {pot.effect} · 单件售价 {Math.trunc(pot.value * 0.6)}G
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onUseConsumable(pot)}
                          className="rpg-btn px-3 py-1.5 rounded text-xs"
                        >
                          使用
                        </button>
                      </div>
                    ))}
                    {player.inventory.scrolls.map((sc) => {
                      const sp = SPELL_BOOK[sc.spellEnum];
                      const learned = player.spells.includes(sc.spellEnum);
                      const jobOk = !sp.jobs || sp.jobs.includes(player.job);
                      return (
                        <div
                          key={sc.itemId}
                          className="flex items-center justify-between gap-2 p-2.5 rounded border bg-[#171c28] border-[#323b4d]"
                        >
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-bold text-violet-200">
                              <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                              <span>
                                {sc.name}
                                {(sc.quantity ?? 1) > 1 ? ` ×${sc.quantity}` : ''}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {learned
                                ? '已学会该法术'
                                : !jobOk
                                ? `仅限${sp.jobs?.map((j) => JOB_NAMES[j]).join('/')}`
                                : `可习得：${sp.name}`}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={learned || !jobOk}
                            onClick={() => onUseConsumable(sc)}
                            className="rpg-btn px-3 py-1.5 rounded text-xs"
                          >
                            研习
                          </button>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            )}
          </div>

          {/* Right: Live EquipPreview Diff Panel */}
          <div className="lg:col-span-5 bg-[#0d1118] border border-[#343c4d] rounded-lg p-4">
            <div className="text-xs font-bold text-amber-200 mb-2">实时战力对比预览</div>
            {!preview ? (
              <div className="text-xs text-slate-400 py-8 text-center">
                悬停或点击左侧任意武器/护甲，即可查看更换后的详细属性变化与套装影响。
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs border-b border-[#252d3c] pb-2">
                  <div className="text-slate-400">{preview.slotName}对比：</div>
                  <div className="font-semibold text-slate-100 mt-0.5">
                    {preview.currentName} <span className="text-amber-400">→</span> {preview.newName}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                  {preview.metrics
                    .filter((m) => m.before !== 0 || m.after !== 0)
                    .map((m) => (
                      <div key={m.key} className="flex items-center justify-between bg-[#141923] px-2 py-1 rounded">
                        <span className="text-slate-400">{m.label}</span>
                        <span className={`font-mono-num font-semibold ${STYLE_COLOR[m.style]}`}>
                          {EquipPreview.formatValue(m.after, m.unit)} ({m.deltaText})
                        </span>
                      </div>
                    ))}
                </div>

                {preview.specialDiff.length > 0 && (
                  <div className="text-xs space-y-1">
                    <div className="text-slate-400">词条变化：</div>
                    {preview.specialDiff.map((d, i) => (
                      <div key={i} className={STYLE_COLOR[d.style]}>
                        {d.text}
                      </div>
                    ))}
                  </div>
                )}

                {preview.lostSets.length > 0 && (
                  <div className="text-xs text-rose-400">⚠ 将失去套装：{preview.lostSets.join('、')}</div>
                )}
                {preview.gainedSets.length > 0 && (
                  <div className="text-xs text-emerald-400">✦ 将激活套装：{preview.gainedSets.join('、')}</div>
                )}

                <div className={`text-xs pt-2 border-t border-[#252d3c] font-semibold ${STYLE_COLOR[preview.verdictStyle]}`}>
                  结论：{preview.verdictText}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
