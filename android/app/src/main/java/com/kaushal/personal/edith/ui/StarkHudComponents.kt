package com.kaushal.personal.edith.ui

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.cos
import kotlin.math.sin

object StarkColors {
    val Obsidian = Color(0xFF020409)
    val Panel = Color(0xFF0A1424)
    val Cyan = Color(0xFF00F0FF)
    val ArcBlue = Color(0xFF2694FF)
    val Emerald = Color(0xFF10E58B)
    val Amber = Color(0xFFFFB020)
    val Crimson = Color(0xFFFF3355)
}

@Composable
fun ArcReactorOrb(
    active: Boolean,
    modifier: Modifier = Modifier,
    onClick: (() -> Unit)? = null
) {
    val infinite = rememberInfiniteTransition(label = "reactor")
    val outerAngle by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(24000, easing = LinearEasing)),
        label = "outer"
    )
    val innerAngle by infinite.animateFloat(
        initialValue = 360f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(tween(12000, easing = LinearEasing)),
        label = "inner"
    )

    Box(
        modifier = modifier
            .size(164.dp)
            .let { m -> if (onClick != null) m.clickable { onClick() } else m },
        contentAlignment = Alignment.Center
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val radius = size.minDimension / 2f
            val center = Offset(size.width / 2f, size.height / 2f)

            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        StarkColors.Cyan.copy(alpha = if (active) 0.30f else 0.08f),
                        Color.Transparent
                    ),
                    center = center,
                    radius = radius
                ),
                radius = radius,
                center = center
            )

            // Outer precision tick ring
            val outerRot = if (active) outerAngle else 0f
            rotate(outerRot, pivot = center) {
                for (i in 0 until 36) {
                    val rad = Math.toRadians((i * 10).toDouble())
                    val rStart = radius * (if (i % 3 == 0) 0.80f else 0.86f)
                    val rEnd = radius * 0.94f
                    drawLine(
                        color = StarkColors.Cyan.copy(alpha = if (active && i % 3 == 0) 0.9f else 0.25f),
                        start = Offset(
                            center.x + (rStart * cos(rad)).toFloat(),
                            center.y + (rStart * sin(rad)).toFloat()
                        ),
                        end = Offset(
                            center.x + (rEnd * cos(rad)).toFloat(),
                            center.y + (rEnd * sin(rad)).toFloat()
                        ),
                        strokeWidth = if (i % 3 == 0) 3.5f else 1.5f
                    )
                }
            }

            // Counter-rotating arc segments
            val innerRot = if (active) innerAngle else 0f
            rotate(innerRot, pivot = center) {
                val arcRadius = radius * 0.66f
                val topLeft = Offset(center.x - arcRadius, center.y - arcRadius)
                val arcSize = Size(arcRadius * 2f, arcRadius * 2f)
                for (seg in 0 until 4) {
                    drawArc(
                        color = if (active) StarkColors.Cyan else StarkColors.Cyan.copy(alpha = 0.28f),
                        startAngle = seg * 90f + 12f,
                        sweepAngle = 62f,
                        useCenter = false,
                        topLeft = topLeft,
                        size = arcSize,
                        style = Stroke(width = 7f, cap = StrokeCap.Round)
                    )
                }
            }

            // Core glow
            drawCircle(
                brush = Brush.radialGradient(
                    colors = listOf(
                        Color.White,
                        StarkColors.Cyan.copy(alpha = if (active) 0.85f else 0.28f),
                        Color.Transparent
                    ),
                    center = center,
                    radius = radius * 0.42f
                ),
                radius = radius * 0.42f,
                center = center
            )
        }
    }
}

@Composable
fun StarkHudCard(
    borderColor: Color = StarkColors.Cyan.copy(alpha = 0.35f),
    content: @Composable ColumnScope.() -> Unit
) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(StarkColors.Panel.copy(alpha = 0.94f), RoundedCornerShape(16.dp))
            .border(1.dp, borderColor, RoundedCornerShape(16.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        content = content
    )
}

@Composable
fun StarkTelemetryStrip(
    musicOnline: Boolean,
    peersCount: Int,
    shieldActive: Boolean
) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        TelemetryPill(
            label = "ACOUSTICS",
            value = if (musicOnline) "ARMED" else "OFF",
            color = if (musicOnline) StarkColors.Emerald else StarkColors.Crimson,
            modifier = Modifier.weight(1f)
        )
        TelemetryPill(
            label = "STARK LINK",
            value = if (peersCount > 0) "$peersCount NODE" else "STANDBY",
            color = if (peersCount > 0) StarkColors.Emerald else StarkColors.Amber,
            modifier = Modifier.weight(1f)
        )
        TelemetryPill(
            label = "SHIELD",
            value = if (shieldActive) "LOCKED" else "OPEN",
            color = if (shieldActive) StarkColors.Cyan else StarkColors.Amber,
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun TelemetryPill(
    label: String,
    value: String,
    color: Color,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .background(StarkColors.Panel, RoundedCornerShape(10.dp))
            .border(1.dp, color.copy(alpha = 0.3f), RoundedCornerShape(10.dp))
            .padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(label, color = Color.White.copy(alpha = 0.55f), fontSize = 9.sp, fontFamily = FontFamily.Monospace)
        Text(value, color = color, fontSize = 11.sp, fontWeight = FontWeight.ExtraBold, fontFamily = FontFamily.Monospace)
    }
}
