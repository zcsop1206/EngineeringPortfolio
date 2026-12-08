---
study: basic
id: sd-dfe
title: Design for the environment, energy quality and policy
area: mat
needs: [sd-lca]
build: 1
tracks: [mie315]
hidden: never
---

> Written by a model for Adit. Not Adit's words.

Needs: the [functional unit](sd-lca.md#^functional-unit) and the [boundary](sd-lca.md#^boundary).
^needs

The designer decides most of a product's impact before it exists, across all five life cycle stages. This doc is the designer's toolkit and its reasons: read a brief into functions, objectives and constraints; pick a strategy; show its effect stage by stage; match energy to need; see what the market and the law make others pay for; and sell a service instead of a product when that aligns the seller's profit with lower impact.
^thread

## Reading a brief

> [!def] Functions, objectives, constraints
> A **function** is what the design does, as a verb and a noun, unquantified: without it, the thing is not this product. An **objective** is what it should do more or less of: a measurable, scored quantity. A **constraint** is a pass/fail gate: an option that fails it is out. The words of a brief signal which is which: "must" marks a constraint, while "should", "as much as possible" and "minimise" mark objectives. One attribute can carry both: a floor that must be met and, above it, more is better.
^focs

> [!example] A school bus brief
> "The district needs to carry 60 pupils per route. Buses must meet the provincial crash standard and must be in service by September. They should use as little diesel as possible and should be as quiet as possible near schools." Sort the brief.
^ex-bus

> [!solution]- Solution
> methods: foc-split
> Function: carry pupils to school. Objectives: least fuel, least noise. Constraints: at least 60 pupils per route, the crash standard, in service by September. The 60 is a floor, so it is a constraint; "the most pupils possible" would have made it an objective.

## Strategies and the five stages

> [!def] The five stages and the strategy families
> The product life cycle has five stages: **pre-manufacturing** (extract and refine materials), **manufacturing** (form, assemble, package), **transportation** (distribute and store), **use**, and **end of life** (reuse, remanufacture, recycle, compost, incinerate, landfill). The strategy families: minimise material; minimise energy; use low-impact materials; use low-impact energy; optimise the product's lifetime (durability, repair, upgrade, sharing); extend the material's lifetime (recyclable materials, material codes, take-back); facilitate disassembly (fewer and common fasteners, no glue, toxic and valuable parts easy to reach); and design the system around the product.
^strategies

> [!thm] Proposition 1 (where a strategy acts)
> A change acts on every stage whose flows depend on what it changes, not only on the stage it targets. A change that lengthens a product's life divides the fixed per-unit flows of pre-manufacturing, manufacturing, transportation and end of life by the ratio of lifetimes, per functional unit that includes time.
^stage-effects

> [!proof]- Proof (d 1)
> 1. Per functional unit of $T$ years of service, a product lasting $L$ years needs $T/L$ units.
> 2. Each per-unit flow of the non-use stages is multiplied by $T/L$. Doubling $L$ halves those flows.
> 3. The use flows per year depend on how the product runs, not how long it lasts, so they change only if the change also alters operation.
^p-stage-effects

> [!def] Before and after flow diagrams
> Draw the five stages as boxes in a row, inputs above and outputs below, for the design before and after one change. Show only the flows the change alters, each with a number (an estimate is fine) and a note of why it moved. Mark the stages that do not change as "no change", and show the side effects honestly: a screw instead of glue adds a little steel.
^flow-diagram

> [!example] A desk lamp
> A desk lamp's shade, arm and base are glued, so a failed switch scraps the whole lamp. Propose one specific disassembly change and sketch its before and after flows per 10 years of light.
^ex-lamp

> [!solution]- Solution
> methods: dfe-flow-diagram
> Change: the switch clips into the base and the arm joins the base with one common screw. Before, two lamps per 10 years: double the aluminium and the plastic in pre-manufacturing, two assemblies in manufacturing, two shipments, and two whole lamps landfilled. After, one lamp and one switch: half the materials plus a screw and a switch, one assembly, one shipment and a small part, and at end of life the aluminium arm recycled separately. Use: no change, since the bulb draws the same power.

> [!trap] Bio-based is not biodegradable
> Making a chemical from plants instead of oil changes where it comes from, not what it is. An identical molecule behaves the same in the factory, in use and at disposal, so only the upstream flows change. Smallest case: bio-based polyethylene is chemically polyethylene and no more compostable than the fossil kind.
^trap-bio

## Energy quality

> [!def] Energy quality
> Energy forms differ in how much useful work they can still give. Electrical, mechanical and chemical energy are high quality. High-temperature heat is medium. Low-temperature heat and diffuse radiation are low, and heat at ambient temperature is useless. Exergy, the most work obtainable relative to the surroundings, measures it.
^energy-quality

> [!thm] Proposition 2 (heat's quality)
> At most a fraction $1 - T_0/T$ of heat $Q$ at absolute temperature $T$ can become work, with the surroundings at $T_0$. So heat near ambient has almost no quality.
^carnot

> [!proof]- Proof (d 1.5)
> 1. A reversible engine between $T$ and $T_0$ takes in entropy $Q/T$ and must reject at least that much, so it rejects heat of at least $T_0 Q/T$.
> 2. The work is $Q - Q_0 \le Q(1 - T_0/T)$.
> 3. At $T = 1{,}000$ K and $T_0 = 300$ K the fraction is 0.7; at 330 K it is 0.09.
^p-carnot

> [!def] Matching and cascading
> **Matching**: meet each need with the lowest-quality source that can do it, because every step down the ladder throws away the ability to do work, and stepping back up is lossy. **Cascading**: use energy at its highest quality first, then pass what that use rejects to a need that accepts lower quality, step by step towards ambient.
^cascading

> [!example] A bakery
> An electric bakery oven runs at 220 °C and vents hot air at 150 °C. The bakery also washes trays in 60 °C water and heats its shop in winter. Propose a cascade, and one change that improves matching.
^ex-bakery

> [!solution]- Solution
> methods: cascading
> Cascade: the vent air (medium quality) preheats the tray-wash water to 60 °C, and the wash water's waste heat (low) warms the shop's incoming air in winter. Each step needs only the quality the step before it rejects. Matching: heat the wash water with a heat pump or solar collector instead of an electric element, since electricity is the highest-quality form and 60 °C water needs little.

## Who pays: externalities and carbon pricing

> [!def] Externality and regulation
> An **externality** is a cost or benefit a firm causes but does not carry in its own accounts. Pollution borne by downwind towns is a negative one. **Regulation** makes the firm carry it. Direct rules set limits by law: zoning (where an activity may happen), product and process requirements (what must be fitted or done), bans (what may not be used), and performance standards (a measured limit). They make firms comply at least cost but give no reason to beat the limit. Indirect tools pay for behaviour: usage charges, certification labels, deposit-refund, subsidies for clean technology, and making producers responsible at end of life.
^externality

> [!def] Carbon pricing
> A **tax** fixes the price of a tonne and lets the total emitted float. **Cap and trade** fixes the total: the government issues allowances up to a cap that falls each year, firms must hold one per tonne, and trading sets the price. Firms that can cut cheaply sell spare allowances, so the cuts happen where they cost least. An **output-based pricing system** sets a standard of emissions per unit of output for each industry: a facility above it pays for the excess, and one below it earns credits it can use, bank or sell. It prices intensity, so a growing but cleaner plant is not penalised for growing. In Canada, as of this course: Quebec runs cap and trade, the Northwest Territories tax large emitters directly, and the other provinces, Ontario included, use output-based pricing. Ontario ended its cap and trade in 2018.
^carbon-pricing

> [!def] Offsets and additionality
> An **offset** pays for a removal or an avoided emission elsewhere to cancel one's own. It counts only if it is **additional**: it would not have happened without the payment. It must also be verified, permanent and enforceable, and not displace the people where it is done. An unverified offset sold as neutrality is greenwashing.
^offsets

> [!trap] Additionality is not an externality
> "A cost a firm causes but does not pay" is the externality. Additionality is the offset test, "would it have happened anyway?". Smallest case: paying to protect a forest nobody planned to cut causes no externality and is not additional.
^trap-additionality

> [!def] Emission scopes and greenwashing
> **Scope 1** is a firm's direct emissions. **Scope 2** is the emissions of the energy it buys. **Scope 3** is everything else in its value chain, upstream and downstream. A claim of neutrality that counts scopes 1 and 2 when scope 3 dominates is greenwashing: a selective account presented as the whole.
^scopes

## Selling the service

> [!def] Product-service systems
> A **product-service system** sells the satisfaction of a need, with the provider usually keeping ownership. **Product-oriented**: the customer owns the product and buys services with it (a maintenance plan). **Use-oriented**: the customer gets access to a product the provider owns (rental, sharing, pooling, a laundromat). **Result-oriented**: the customer buys an agreed result with no product specified (pay per page printed, per room kept warm).
^pss

> [!thm] Proposition 3 (aligned incentive)
> When a provider is paid per unit of result and pays for the products, materials and energy itself, its profit rises when the material and energy per unit of result fall.
^pss-incentive

> [!proof]- Proof (d 0.5)
> 1. The provider's profit per unit of result is the price minus its cost per unit of result.
> 2. That cost includes the products' purchase and disposal spread over their service, plus the materials and energy consumed per unit of result.
> 3. The price is fixed per result, so anything that cuts those inputs (durability, maintenance, reuse, efficient operation) raises profit. A product seller is paid per unit sold, so the same changes lower its sales.
^p-pss-incentive

> [!example] Office printing
> A firm buys printers and toner. Design a result-oriented alternative, and name three ways the provider will cut impact.
^ex-printing

> [!solution]- Solution
> methods: pss-design
> The provider owns and services the printers and is paid per page printed. To cut its costs it will: pick durable, repairable printers and refurbish them between clients; refill and take back toner cartridges; and set double-sided printing and sleep modes by default. Each cut lowers the material or energy per page, which is the functional unit.

## Beyond the environment

> [!def] Financial and societal analyses
> A **financial** analysis follows the same stages from the manufacturer's view: capital, operating costs or savings, maintenance, replacement, and salvage or disposal, brought to one time with an interest rate, $F = P(1+i)^N$. The rate is the firm's minimum attractive rate of return, higher with risk. A **societal** analysis scores effects on five stakeholder groups: workers, the local community, society, consumers, and the other actors in the value chain. All three analyses must cover the same stages, or their results cannot be set side by side.
^triple
