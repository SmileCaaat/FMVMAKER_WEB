# Render the teacher's click sequence with the local PowerPoint engine. The source is
# opened as a read-only untitled copy. No presentations are saved or overwritten.
param([Parameter(Mandatory=$true)][string]$Deck, [string]$Output='制作校验.local/bayoriginal')
$ErrorActionPreference='Stop'
$source=(Resolve-Path -LiteralPath $Deck).Path
$root=[System.IO.Path]::GetFullPath($Output)
foreach ($part in 'slides','steps','thumbs') {
  [void][System.IO.Directory]::CreateDirectory((Join-Path $root $part))
}
$ppt=New-Object -ComObject PowerPoint.Application
$doc=$ppt.Presentations.Open($source,-1,-1,0)
try {
  if ($doc.Slides.Count -ne 34) { throw 'Expected 34 slides. Check the teaching plan before changing the source deck.' }
  $counts=[ordered]@{}
  foreach ($slide in $doc.Slides) {
    $i=[int]$slide.SlideIndex
    $slide.Export("$root/slides/$i.png",'PNG',1920,1080)
    $slide.Export("$root/thumbs/$i.jpg",'JPG',480,270)
    if ($i -eq 16) {
      [void][System.IO.Directory]::CreateDirectory((Join-Path $root 'p16'))
      $diagrams=@($slide.Shapes | Where-Object { $_.Id -in 2,17,21 })
      if ($diagrams.Count -ne 3) { throw 'The two original diagrams have changed.' }
      foreach ($shape in $diagrams) { $shape.Visible=0 }
      $slide.Export("$root/p16/16-summary.png",'PNG',1920,1080)
      foreach ($shape in $diagrams) { $shape.Visible=-1 }
    }
    if ($i -in (11..13 + 22..28)) { continue }
    $groups=@{}
    $step=0
    foreach ($effect in $slide.TimeLine.MainSequence) {
      if ($effect.Timing.TriggerType -eq 1) { $step++; $groups[$step]=@() }
      if (!$step) { continue } # initial automatic animations
      $para=0
      try { $para=[int]$effect.Paragraph } catch { $para=0 }
      $groups[$step]+=@{Shape=$effect.Shape; Paragraph=$para}
    }
    $counts["$i"]=$step
    if ($i -eq 15) {
      # The only emphasis click changes the colour of the quote to theme Accent 2.
      [System.IO.File]::Copy("$root/slides/$i.png","$root/steps/$i-0.png",$true)
      $groups[1][0].Shape.TextFrame.TextRange.Font.Color.ObjectThemeColor=6
      $slide.Export("$root/steps/$i-1.png",'PNG',1920,1080)
      continue
    }
    # Hide the last group first so no removed shape can disturb the timing list.
    for ($j=$step;$j -gt 0;$j--) {
      foreach ($act in $groups[$j]) {
        if ($act.Paragraph -gt 0) {
          $p=$act.Shape.TextFrame2.TextRange.Paragraphs($act.Paragraph,1)
          $p.Font.Fill.Transparency=1
          if ($p.ParagraphFormat.Bullet.Visible -eq -1) { $p.ParagraphFormat.Bullet.Visible=0 }
        } else {
          $act.Shape.Visible=0
        }
      }
      $slide.Export("$root/steps/$i-$($j-1).png",'PNG',1920,1080)
    }
    Write-Output "P$i +$step"
  }
  $counts | ConvertTo-Json | Set-Content "$root/steps.json" -Encoding UTF8
} finally {
  $doc.Close()
}
