# 文本 RPG 部署包（v56）

## 环境要求
- Python 3.10+（开发环境 3.11，仅用标准库，零第三方依赖）
- Windows 建议 PowerShell / Windows Terminal；Linux/macOS 直接跑

## 启动
    python hybrid_rpg.py            # 逐行终端模式
    python -m hybrid_rpg_2d         # 2D 界面模式

## 验证部署
    python tools_verify_data.py     # 数据文件结构校验
    python test_hybrid_rpg.py       # 612 项逻辑测试
    python hybrid_rpg_2d/test_2d.py # 255 项界面测试

## 目录结构
    core.py               全部游戏逻辑
    data_loader.py        常量加载器（JSON -> 类属性）
    hybrid_rpg.py         逐行模式入口
    hybrid_rpg_2d/        2D 模式包（python -m 启动）
    data/                 全部数值/物品/敌人/法术配置（策划直接改这里）
    data/README.md        每个字段的含义与合理范围

## 改数值
直接改 data/*.json，改完跑 tools_verify_data.py 校验。
改坏了游戏不会崩，会打告警并退回内置默认值。

## 常用环境变量
    RPG_NOLOG=1             关闭会话日志
    RPG_DATA_SOURCE=python  绕过 JSON 用内置默认值（应急）
    RPG_DATA_DIR=/path      使用其他数据目录

## v56 变更
- 地图符号等宽化：□→. ◎→@ ▩→# Ω→C，修复移动时地图变形
- 清理血月祭司幽灵数据（元素表有、敌池无）
