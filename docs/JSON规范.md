# JSON 规范

项目配置文件名固定为：

```text
project.fmvmaker.json
```

位于项目文件夹根目录。也可通过编辑器 **导出 JSON** 下载，或通过 **导入 JSON** 加载（无需完整文件夹）。

## 顶层结构

```json
{
  "version": "0.1.0",
  "projectName": "项目名称",
  "entryNodeId": "node_video_001",
  "nodes": [],
  "edges": [],
  "inventory": [],
  "variables": [],
  "buttonStylePresets": [],
  "transitionMode": "fadeBlack",
  "transitionDurationMs": 400,
  "internalTransitionMode": "crossfade",
  "internalTransitionDurationMs": 300
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| version | string | 格式版本，当前 `0.1.0` |
| projectName | string | 项目显示名称 |
| entryNodeId | string | 播放入口节点 ID |
| nodes | FmvProjectNode[] | 所有节点 |
| edges | FmvProjectEdge[] | 所有连线 |
| inventory | InventoryItem[] | 物品定义（预留） |
| variables | GameVariableDefinition[] | 可选，数值变量（好感、分数等） |
| buttonStylePresets | ButtonStylePreset[] | 可选，按钮样式预设库 |
| buttonClickSound | string | 可选，项目默认 VideoBlock 点击音效 |
| buttonClickSoundVolume | number | 可选，0–1，默认点击音效音量 |
| transitionMode | enum | 可选，`none` / `fadeBlack` / `crossfade`，默认 `fadeBlack` |
| transitionDurationMs | number | 可选，节点间转场毫秒，默认 `400` |
| internalTransitionMode | enum | 可选，同节点内转场（如 main→idle），默认 `crossfade` |
| internalTransitionDurationMs | number | 可选，默认同节点内 `300` |
| liveSession | LiveSessionSettings | 可选，现场互动（弹幕、投票、房间编号等），见下文 |

## 现场互动 liveSession

写入项目 JSON，由编辑器 **现场配置** 维护，打包 ZIP 时一并导出。

| 字段 | 类型 | 说明 |
|------|------|------|
| danmakuSpeed | string | 弹幕速度：`slowest` / `slow` / `medium` / `fast` |
| danmakuDensity | string | 同屏条数：`low` / `medium` / `high` |
| danmakuFontSize | string | 字号：`medium` / `large` / `xlarge` / `xxlarge` |
| danmakuFontWeight | string | 字重：`normal` / `bold` |
| danmakuColored | boolean | 弹幕按观众染色 |
| showDanmaku | boolean | 主持画面显示弹幕 |
| showVoteBadges | boolean | 选项角标显示票数 |
| showVoteTallyInPanel | boolean | 右侧面板分项票数 |
| danmakuQuickPhrases | string[] | 观众页快捷语，最多 12 条 |
| liveRoomMode | string | 房间模式：`random`（每次新建）/ `fixed`（固定编号） |
| fixedLiveRoomId | string | 固定房间编号（如 `fmv-class-01`），`liveRoomMode=fixed` 时生效 |

固定房间下观众链接 `?room=` 不变，二维码可长期复用。

## 数值变量 GameVariableDefinition

```json
{
  "id": "affection_alice",
  "name": "Alice 好感",
  "defaultValue": 0
}
```

| 字段 | 说明 |
|------|------|
| id | 唯一 ID，供条件与效果引用 |
| name | 显示名称（End 结算页展示用） |
| defaultValue | 初始值，默认 `0` |

### VariableCondition（选项显示门控）

```json
{ "variableId": "affection_alice", "op": "gte", "value": 5 }
```

| op | 含义 |
|----|------|
| gte / lte / gt / lt / eq | ≥ / ≤ / > / < / = |

### VariableEffect（点击或进入节点时增减）

```json
{ "variableId": "affection_alice", "op": "add", "value": 1 }
```

| op | 含义 |
|----|------|
| set | 设为 value |
| add | 当前值 + value |

## 按钮样式预设 ButtonStylePreset

```json
{
  "id": "preset_primary",
  "name": "主色按钮",
  "builtIn": true,
  "style": {
    "backgroundColor": "#2563eb",
    "color": "#ffffff",
    "borderRadius": 8,
    "fontSize": 16
  }
}
```

| 字段 | 说明 |
|------|------|
| id | 唯一标识 |
| name | 显示名称 |
| builtIn | 可选，内置预设为 `true`，不可在编辑器中删除 |
| style | 同 VideoBlock 的 `buttonStyle` 结构 |

VideoBlock 可额外保存 `buttonStylePresetId` 引用预设；播放器实际渲染仍使用 `buttonStyle` 字段。

## 节点对象 FmvProjectNode

```json
{
  "id": "node_video_001",
  "type": "Video",
  "position": { "x": 280, "y": 180 },
  "data": { }
}
```

| 字段 | 说明 |
|------|------|
| id | 全局唯一，建议 `node_{type}_{随机}` |
| type | 见下表 |
| position | 编辑器画布坐标 |
| data | 节点属性，结构见 [节点参考](./节点参考.md) |

**内嵌音频：** Start / End / Failed / Video / VideoContext / Image / ImageContext 的 `data.audioBlocks` 为 `AudioEmbeddedBlock[]`，随节点一并保存，不展开为独立节点。

```json
"audioBlocks": [
  {
    "id": "audio_001",
    "type": "AudioBlock",
    "data": {
      "audio": "Assets/audio/bgm.mp3",
      "volume": 0.8,
      "playbackRate": 1,
      "showTiming": "onStart",
      "loop": true
    }
  }
]
```

| type | 播放器是否使用 |
|------|----------------|
| Start / End / Failed / Video / VideoContext / Image / ImageContext / VideoBlock / ImageBlock / TextBlock / HotspotBlock / MediaToggleBlock | 是 |
| Comment | 否（仅编辑器排版注释） |

### KenBurnsSettings（Image / ImageContext 可选）

```json
"kenBurns": {
  "enabled": true,
  "durationSeconds": 8,
  "scaleFrom": 1,
  "scaleTo": 1.12,
  "translateX": 0,
  "translateY": -3
}
```

### ImageContext 内嵌子块（编辑器）

与 VideoContext 相同，保存在 `data.blocks[]`；导出 JSON 时展开为独立 Block 节点 + `block-in` 边。VideoContext / ImageContext 均可含 `VideoBlock`、`HotspotBlock`、`MediaToggleBlock`、`ImageBlock`、`TextBlock`。

**MediaToggleBlock 示例（内嵌于 VideoContext）：**

```json
{
  "id": "block_toggle_001",
  "type": "MediaToggleBlock",
  "data": {
    "label": "查看线索",
    "buttonRect": { "x": 0.7, "y": 0.85, "width": 0.2, "height": 0.08 },
    "mediaType": "image",
    "mediaPath": "Assets/image/clue.png",
    "mediaRect": { "x": 0.2, "y": 0.15, "width": 0.5, "height": 0.5 },
    "mediaOpacity": 1,
    "mediaFit": "contain",
    "showTiming": "onIdle",
    "participateInVote": false,
    "variableEffects": [
      { "variableId": "curiosity", "op": "add", "value": 1 }
    ]
  }
}
```

VideoBlock / HotspotBlock 可选字段 `participateInVote`（boolean，默认 `true`）控制现场投票；MediaToggleBlock 默认 `false`。

**HotspotBlock 示例（内嵌于 ImageContext）：**

```json
{
  "id": "block_hotspot_001",
  "type": "HotspotBlock",
  "data": {
    "label": "门",
    "destinationNodeId": "node_video_next",
    "hotspotRect": { "x": 0.4, "y": 0.35, "width": 0.2, "height": 0.35 },
    "shape": "path",
    "hotspotPath": [
      { "x": 0.1, "y": 0.05 },
      { "x": 0.9, "y": 0.05 },
      { "x": 0.85, "y": 0.95 },
      { "x": 0.15, "y": 0.95 }
    ],
    "hotspotStylePresetId": "custom",
    "hotspotStyle": {
      "hoverEffect": "popOut",
      "popOutSource": "image",
      "popOutImage": "Assets/image/door_detail.png",
      "popOutPreset": "normal",
      "edgeSoftness": 0.25,
      "clickRipple": true
    }
  }
}
```

| hotspotStyle 字段 | 说明 |
|-------------------|------|
| popOutSource | `background`（仅 ImageContext 底图裁切）/ `image` / `video` |
| popOutImage | Assets 图片路径，`popOutSource=image` 时必填 |
| popOutVideo | Assets 视频路径，`popOutSource=video` 时必填 |
| popOutPreset | `subtle` / `normal` / `strong` |

旧版 JSON 若含 `popOutSource: "imageBlock"` 或 `"videoBlock"`，加载时会映射为 `image` / `video`，但需重新配置 `popOutImage` / `popOutVideo`。

## 连线对象 FmvProjectEdge

```json
{
  "id": "edge_001",
  "source": "node_start",
  "target": "node_video_001",
  "sourceHandle": "flow-out",
  "targetHandle": "flow-in"
}
```

| sourceHandle | 含义 |
|--------------|------|
| `flow-out` | 主流程输出 |
| `block-out` | Block 挂载输出 |

| targetHandle | 含义 |
|--------------|------|
| `flow-in` | 主流程输入 |
| `block-in` | VideoContext / ImageContext 接收 Block |

## 物品对象 InventoryItem（预留）

```json
{
  "id": "key_001",
  "name": "钥匙",
  "multiUse": false
}
```

## 完整示例

```json
{
  "version": "0.1.0",
  "projectName": "示例 FmvMaker 项目",
  "entryNodeId": "node_video_001",
  "buttonStylePresets": [
    {
      "id": "preset_primary",
      "name": "主色按钮",
      "builtIn": true,
      "style": {
        "backgroundColor": "#2563eb",
        "color": "#ffffff",
        "borderRadius": 8,
        "fontSize": 16
      }
    }
  ],
  "nodes": [
    {
      "id": "node_start",
      "type": "Start",
      "position": { "x": 80, "y": 200 },
      "data": { "title": "开始", "entryNodeId": "node_video_001" }
    },
    {
      "id": "node_video_001",
      "type": "Video",
      "position": { "x": 280, "y": 180 },
      "data": {
        "title": "开场视频",
        "video": "Assets/video/opening.mp4",
        "idleLoopVideo": "",
        "isLooping": false,
        "nextNodeId": "node_context_001",
        "audioBlocks": [
          {
            "id": "audio_opening",
            "type": "AudioBlock",
            "data": {
              "audio": "Assets/audio/opening_bgm.mp3",
              "volume": 0.7,
              "playbackRate": 1,
              "showTiming": "onStart",
              "loop": true
            }
          }
        ]
      }
    },
    {
      "id": "node_context_001",
      "type": "VideoContext",
      "position": { "x": 520, "y": 160 },
      "data": {
        "title": "对话分支",
        "video": "Assets/video/dialog.mp4",
        "idleLoopVideo": "Assets/video/dialog_idle.mp4",
        "isLooping": false
      }
    },
    {
      "id": "node_block_a",
      "type": "VideoBlock",
      "position": { "x": 520, "y": 360 },
      "data": {
        "decisionText": "选项 A",
        "destinationNodeId": "node_video_end",
        "buttonStylePresetId": "preset_primary",
        "buttonRect": { "x": 0.1, "y": 0.75, "width": 0.35, "height": 0.08 },
        "buttonStyle": {
          "backgroundColor": "#2563eb",
          "color": "#ffffff",
          "borderRadius": 8,
          "fontSize": 18
        }
      }
    },
    {
      "id": "node_video_end",
      "type": "Video",
      "position": { "x": 780, "y": 180 },
      "data": {
        "title": "结局",
        "video": "Assets/video/ending.mp4",
        "isLooping": false,
        "nextNodeId": "node_end"
      }
    },
    {
      "id": "node_end",
      "type": "End",
      "position": { "x": 1020, "y": 200 },
      "data": {
        "title": "好结局",
        "message": "感谢游玩",
        "endingCode": "GOOD_01",
        "showScoreSummary": true,
        "showReturnToStart": true,
        "showReplay": true,
        "replayNodeId": "node_video_001"
      }
    }
  ],
  "edges": [
    {
      "id": "e1",
      "source": "node_start",
      "target": "node_video_001",
      "sourceHandle": "flow-out",
      "targetHandle": "flow-in"
    },
    {
      "id": "e2",
      "source": "node_video_001",
      "target": "node_context_001",
      "sourceHandle": "flow-out",
      "targetHandle": "flow-in"
    },
    {
      "id": "e3",
      "source": "node_block_a",
      "target": "node_context_001",
      "sourceHandle": "block-out",
      "targetHandle": "block-in"
    },
    {
      "id": "e4",
      "source": "node_context_001",
      "target": "node_video_end",
      "sourceHandle": "flow-out",
      "targetHandle": "flow-in"
    },
    {
      "id": "e5",
      "source": "node_video_end",
      "target": "node_end",
      "sourceHandle": "flow-out",
      "targetHandle": "flow-in"
    }
  ],
  "inventory": []
}
```

## 导入与校验

**导入 JSON** 时会校验：

- 合法 JSON 语法
- 存在 `nodes`、`edges` 数组
- 每个节点有 `id`、`type`、`position`
- 每条连线引用的 source / target 节点存在

校验失败会在状态栏显示错误，不会部分加载。

## 保存与同步规则

编辑器保存时会自动：

1. 将 VideoContext / ImageContext 内嵌子块展开为 flat nodes + block-in 边
2. 从 Start 节点的 `flow-out` 推导 `entryNodeId`（若 Start.data.entryNodeId 为空）
3. 从 Video 节点的 `flow-out` 同步 `data.nextNodeId`
4. 保留节点 `position` 供下次打开恢复布局
5. 写入 `buttonStylePresets`（若存在）

手动编辑 JSON 后可通过 **打开项目** 或 **导入 JSON** 重新加载。
