class_name TabiFabric
# Call TabiFabric.fix(scene) once on a garment or a dressed character.
# Godot reads a normal map from the first UV set only. Tabi's fabric weave
# repeats over the second, so this moves it to the detail layer, which can.


static func fix(root: Node) -> void:
	for node in root.find_children("*", "MeshInstance3D", true, false):
		var mesh: Mesh = node.mesh
		for i in mesh.get_surface_count():
			var material := mesh.surface_get_material(i) as BaseMaterial3D
			if material == null or material.normal_texture == null:
				continue
			if mesh.surface_get_arrays(i)[Mesh.ARRAY_TEX_UV2] == null:
				continue
			material.detail_enabled = true
			material.detail_uv_layer = BaseMaterial3D.DETAIL_UV_2
			material.detail_blend_mode = BaseMaterial3D.BLEND_MODE_MUL
			material.detail_normal = material.normal_texture
			material.normal_texture = null
