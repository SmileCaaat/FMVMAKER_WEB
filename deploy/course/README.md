# 课程目录（挂载进容器的 /data/course）

把一门课放到这里，`/player/` 就能直接放映：

```
deploy/course/
├── project.fmvmaker.json     # 从编辑器「保存」或「打包」里拿
└── Assets/                   # 视频、图片、音频（首字母大写，Linux 区分大小写）
    ├── video/
    └── image/
```

两点约束：

1. **媒体不进镜像**。一门课的视频常是 GB 级，打进镜像会让 `docker save` 从二十几兆
   涨到几十 GB，而且换课程就得重建镜像。所以走只读卷。
2. **这个目录本身不进 git**（.gitignore 已排除）。课程内容由教师自己保管。
